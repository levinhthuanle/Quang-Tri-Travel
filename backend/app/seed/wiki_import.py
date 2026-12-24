"""Import tourist places from Wikidata + Vietnamese Wikipedia as HIDDEN drafts for admin review.

`python -m app.cli import-wiki [--dry-run]`

- Candidates: Wikidata items with coordinates inside the old Quảng Trị province (tourism-relevant types or a heritage
  designation) plus geotagged vi.wikipedia articles in the same box.
- Kept only if the article text places it in Quảng Trị (not Thừa Thiên Huế / Quảng Bình, which share the box).
- Skips anything already in the catalog (same folded name, or closer than DUPLICATE_KM to an existing place).
- New rows: `isActive = false`, `flags` include `needs_review` and the CC BY-SA licence, `sources` the article URLs.
  Text from Wikipedia is CC BY-SA 4.0: keep the source link when publishing. No photos are copied (each Commons file
  has its own author and licence; add them from the admin panel after checking).
- Idempotent: rows are keyed by slug; a re-run updates only rows still flagged `source:wikipedia` that no admin
  has edited (`editedFields` empty) and never re-shows a row.
"""

from __future__ import annotations

import math
import re
import time
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.text import slugify
from app.models import Area, Place

USER_AGENT = "VeQuangTriBot/0.1 (catalog import; https://github.com/levinhthuanle/Quang-Tri-Travel)"
BOX = {"south": 16.30, "west": 106.40, "north": 17.18, "east": 107.45}
DUPLICATE_KM = 1.0
MAX_DESCRIPTION_CHARS = 6000
WIKI_FLAGS = ["source:wikipedia", "license:CC-BY-SA-4.0", "needs_review"]
# Same place under another name in the catalog (folded wiki name -> catalog slug).
ALIASES = {"cau dakrong": "cau-treo-dakrong"}

# Wikidata types worth visiting (English labels of P31). Mountains etc. only when they have a vi article.
KEEP_TYPES = {
    "military base",
    "fire support base",
    "bridge",
    "steel bridge",
    "road bridge",
    "truss bridge",
    "island",
    "river mouth",
    "tunnel network",
    "aerodrome",
    "border checkpoint",
    "pagoda",
    "war cemetery",
    "citadel",
    "minor basilica",
    "church building",
    "temple",
    "museum",
    "monument",
    "memorial",
    "beach",
    "waterfall",
    "nature reserve",
    "national park",
    "forest",
    "rock formation",
    "cave",
    "lake",
    "reservoir",
}
KEEP_WITH_ARTICLE = {"mountain", "summit", "hill", "mountain range", "mountain ridge", "gap", "wind farm", "point"}
# Title patterns that are not places to visit (administrative units, stations, power plants, battles, roads).
SKIP_TITLE = re.compile(
    r"^(xã|phường|thị trấn|thị xã|huyện|thành phố|tỉnh|sông|suối|rào|khe|ga|thủy điện|điện mặt trời|trận|chiến dịch|"
    r"quốc lộ|đường tỉnh|đường|quảng trị$|đông hà$)|\((xã|huyện|phường|thị xã|thành phố)\)",
    re.IGNORECASE,
)
TOURISM_WORDS = re.compile(
    r"di tích|du lịch|danh thắng|thắng cảnh|bãi biển|thác|đèo|rừng|chùa|đền|miếu|nhà thờ|thánh đường|cầu|địa đạo|"
    r"nghĩa trang|căn cứ|sân bay|cửa khẩu|đảo|hồ|suối khoáng|nhà tù|thành cổ|bảo tàng|tượng đài|khu bảo tồn|mũi",
    re.IGNORECASE,
)
OTHER_PROVINCES = re.compile(r"thừa thiên|huế|quảng bình|lệ thủy|quảng ninh, quảng bình", re.IGNORECASE)

SPARQL = """
SELECT ?item ?itemLabel ?coord ?viTitle ?enTitle (GROUP_CONCAT(DISTINCT ?typeLabel; separator="|") AS ?types)
       (SAMPLE(?heritage) AS ?heritageLabel) WHERE {
  SERVICE wikibase:box {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point(%(west)s %(south)s)"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point(%(east)s %(north)s)"^^geo:wktLiteral .
  }
  ?item wdt:P31 ?type .
  ?type rdfs:label ?typeLabel FILTER(lang(?typeLabel)="en")
  OPTIONAL { ?v schema:about ?item ; schema:isPartOf <https://vi.wikipedia.org/> ; schema:name ?viTitle . }
  OPTIONAL { ?e schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?enTitle . }
  OPTIONAL { ?item wdt:P1435 ?h . ?h rdfs:label ?heritage FILTER(lang(?heritage)="vi") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "vi,en". }
}
GROUP BY ?item ?itemLabel ?coord ?viTitle ?enTitle
"""


def _fold(text: str) -> str:
    return slugify(text or "").replace("-", " ")


def _km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(a))


class _Http:
    """Polite client for Wikimedia APIs: one request at a time, retries on 429 / maxlag."""

    def __init__(self) -> None:
        self.client = httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=60)

    def get(self, url: str, params: dict[str, Any], accept: str = "application/json") -> Any:
        for attempt in range(6):
            response = self.client.get(url, params=params, headers={"Accept": accept})
            if response.status_code in (429, 503):
                time.sleep(int(response.headers.get("retry-after", "5")) + attempt * 2)
                continue
            response.raise_for_status()
            body = response.json()
            if isinstance(body, dict) and body.get("error", {}).get("code") == "maxlag":
                time.sleep(5)
                continue
            time.sleep(0.5)
            return body
        raise RuntimeError(f"Wikimedia API kept refusing: {url}")


def _wikidata_candidates(http: _Http) -> dict[str, dict[str, Any]]:
    """{vi or en title or QID: candidate} from Wikidata."""
    body = http.get(
        "https://query.wikidata.org/sparql",
        {"query": SPARQL % BOX, "format": "json"},
        accept="application/sparql-results+json",
    )
    out: dict[str, dict[str, Any]] = {}
    for row in body["results"]["bindings"]:
        types = set(row["types"]["value"].split("|"))
        vi = row.get("viTitle", {}).get("value")
        en = row.get("enTitle", {}).get("value")
        heritage = row.get("heritageLabel", {}).get("value")
        if not (heritage or types & KEEP_TYPES or (types & KEEP_WITH_ARTICLE and vi)):
            continue
        lon, lat = map(float, re.findall(r"[-\d.]+", row["coord"]["value"])[:2])
        qid = row["item"]["value"].rsplit("/", 1)[-1]
        out[vi or qid] = {
            "qid": qid,
            "label": row["itemLabel"]["value"],
            "viTitle": vi,
            "enTitle": en,
            "lat": lat,
            "lon": lon,
            "heritage": heritage,
        }
    return out


def _geosearch_titles(http: _Http) -> dict[str, tuple[float, float]]:
    """Geotagged vi.wikipedia articles inside the box (10 km circles on a grid)."""
    found: dict[str, tuple[float, float]] = {}
    lat = BOX["south"]
    while lat <= BOX["north"] + 0.02:
        lon = BOX["west"]
        while lon <= BOX["east"] + 0.01:
            body = http.get(
                "https://vi.wikipedia.org/w/api.php",
                {
                    "action": "query",
                    "list": "geosearch",
                    "gscoord": f"{lat}|{lon}",
                    "gsradius": 10000,
                    "gslimit": 500,
                    "format": "json",
                    "maxlag": 5,
                },
            )
            for hit in body.get("query", {}).get("geosearch", []):
                if BOX["south"] <= hit["lat"] <= BOX["north"] and BOX["west"] <= hit["lon"] <= BOX["east"]:
                    found[hit["title"]] = (hit["lat"], hit["lon"])
            lon = round(lon + 0.13, 2)
        lat = round(lat + 0.13, 2)
    return found


def _articles(http: _Http, titles: list[str]) -> dict[str, dict[str, Any]]:
    """Plain-text extract, Wikidata id and coordinates of vi.wikipedia articles (redirects followed)."""
    out: dict[str, dict[str, Any]] = {}
    for start in range(0, len(titles), 20):
        batch = titles[start : start + 20]
        body = http.get(
            "https://vi.wikipedia.org/w/api.php",
            {
                "action": "query",
                "titles": "|".join(batch),
                "prop": "extracts|pageprops|coordinates",
                "explaintext": 1,
                "exlimit": "max",
                "exsectionformat": "plain",
                "redirects": 1,
                "format": "json",
                "maxlag": 5,
            },
        )
        # extracts are capped per request; fetch any missing ones one by one
        for page in body.get("query", {}).get("pages", {}).values():
            if "missing" in page:
                continue
            text = page.get("extract")
            if text is None:
                single = http.get(
                    "https://vi.wikipedia.org/w/api.php",
                    {
                        "action": "query",
                        "titles": page["title"],
                        "prop": "extracts",
                        "explaintext": 1,
                        "exsectionformat": "plain",
                        "format": "json",
                        "maxlag": 5,
                    },
                )
                text = next(iter(single["query"]["pages"].values())).get("extract", "")
            coords = (page.get("coordinates") or [{}])[0]
            out[page["title"]] = {
                "title": page["title"],
                "text": text or "",
                "qid": page.get("pageprops", {}).get("wikibase_item"),
                "lat": coords.get("lat"),
                "lon": coords.get("lon"),
            }
    return out


def _clean_description(text: str) -> str:
    """Keep the prose: drop reference/link sections and empty lines, cap the length on a paragraph boundary."""
    text = re.split(r"\n\s*(Tham khảo|Chú thích|Liên kết ngoài|Xem thêm|Đọc thêm|Ghi chú)\s*\n", text)[0]
    paragraphs = [p.strip() for p in text.split("\n") if len(p.strip()) > 40]
    kept: list[str] = []
    for paragraph in paragraphs:
        if sum(len(p) for p in kept) + len(paragraph) > MAX_DESCRIPTION_CHARS:
            break
        kept.append(paragraph)
    return "\n\n".join(kept)


def _is_quang_tri(text: str) -> bool:
    head = text[:600]
    if "Quảng Trị" not in text:
        return False
    # Mentions another province in the opening and not Quảng Trị there: it belongs to the neighbour.
    return not (OTHER_PROVINCES.search(head) and "Quảng Trị" not in head)


def _outside_old_quang_tri(lat: float, lon: float) -> bool:
    """The box also covers north Thừa Thiên Huế on the coast (Phong Điền): south of the Mỹ Chánh river."""
    return lon >= 107.2 and lat < 16.62


def _nearest_area(areas: list[Area], lat: float, lon: float) -> Area:
    return min(areas, key=lambda a: _km(lat, lon, a.latitude, a.longitude))


def collect() -> list[dict[str, Any]]:
    """Fetch and filter candidates (network only, no database)."""
    http = _Http()
    wikidata = _wikidata_candidates(http)
    geo = _geosearch_titles(http)
    titles = sorted(
        {t for t in geo if not SKIP_TITLE.search(t) and TOURISM_WORDS.search(t)}
        | {c["viTitle"] for c in wikidata.values() if c["viTitle"]}
    )
    articles = _articles(http, titles)

    by_qid = {c["qid"]: c for c in wikidata.values()}
    candidates: list[dict[str, Any]] = []
    for title, article in articles.items():
        if SKIP_TITLE.search(title) or not _is_quang_tri(article["text"]):
            continue
        lat, lon = article["lat"], article["lon"]
        coords_from_article = lat is not None
        if lat is None and title in geo:
            lat, lon = geo[title]
            coords_from_article = True
        wd = by_qid.get(article["qid"] or "")
        if lat is None and wd:
            lat, lon = wd["lat"], wd["lon"]
        if lat is None or _outside_old_quang_tri(lat, lon):
            continue
        candidates.append(
            {
                "nameVi": title.split(" (")[0],
                "nameEn": (wd or {}).get("enTitle"),
                "description": _clean_description(article["text"]),
                "lat": lat,
                "lon": lon,
                "heritage": (wd or {}).get("heritage"),
                "coordsUnverified": not coords_from_article,
                "sources": [f"https://vi.wikipedia.org/wiki/{title.replace(' ', '_')}"]
                + ([f"https://www.wikidata.org/wiki/{article['qid']}"] if article["qid"] else []),
            }
        )
    # Wikidata items without a vi article (mostly former bases with English articles): name and position only.
    seen_qids = {a["qid"] for a in articles.values()}
    for c in wikidata.values():
        if c["viTitle"] or c["qid"] in seen_qids or _outside_old_quang_tri(c["lat"], c["lon"]):
            continue
        candidates.append(
            {
                "nameVi": c["label"],
                "nameEn": c["enTitle"] or c["label"],
                "description": "",
                "lat": c["lat"],
                "lon": c["lon"],
                "heritage": c["heritage"],
                "sources": [f"https://www.wikidata.org/wiki/{c['qid']}"]
                + ([f"https://en.wikipedia.org/wiki/{c['enTitle'].replace(' ', '_')}"] if c["enTitle"] else []),
                "noViArticle": True,
            }
        )
    return candidates


def import_wiki(db: Session, dry_run: bool = False) -> dict[str, Any]:
    candidates = collect()
    areas = list(db.scalars(select(Area)))
    existing = list(db.scalars(select(Place)))
    summary: dict[str, Any] = {"candidates": len(candidates), "created": [], "updated": [], "duplicates": []}

    for c in candidates:
        slug = slugify(c["nameVi"])
        row = next((p for p in existing if p.slug == slug), None)
        if row is None and ALIASES.get(_fold(c["nameVi"])) in {p.slug for p in existing}:
            summary["duplicates"].append(f"{c['nameVi']} = {ALIASES[_fold(c['nameVi'])]}")
            continue
        if row is None:
            folded = _fold(c["nameVi"])
            dup = next(
                (
                    p
                    for p in existing
                    if folded in _fold(p.name_vi)
                    or _fold(p.name_vi) in folded
                    or (p.latitude is not None and _km(c["lat"], c["lon"], p.latitude, p.longitude) < DUPLICATE_KM)
                ),
                None,
            )
            if dup is not None:
                summary["duplicates"].append(f"{c['nameVi']} ≈ {dup.name_vi}")
                continue
        elif "source:wikipedia" not in (row.flags or []) or row.edited_fields:
            summary["duplicates"].append(f"{c['nameVi']} (kept as edited)")
            continue

        area = _nearest_area(areas, c["lat"], c["lon"])
        flags = list(WIKI_FLAGS) + (["no_vi_article"] if c.get("noViArticle") else [])
        if c.get("coordsUnverified"):
            flags.append("coords_unverified")
        if c["heritage"]:
            flags.append(f"heritage:{c['heritage']}")
        if dry_run:
            summary["created" if row is None else "updated"].append(f"{c['nameVi']} → {area.slug}")
            continue
        if row is None:
            row = Place(slug=slug, is_active=False, is_demo=False, sort_order=1000)
            db.add(row)
            existing.append(row)
            summary["created"].append(f"{c['nameVi']} → {area.slug}")
        else:
            summary["updated"].append(c["nameVi"])
        row.area_id = area.id
        row.name_vi = c["nameVi"]
        row.name_en = c["nameEn"]
        row.description_vi = c["description"]
        row.address = ""
        row.latitude = c["lat"]
        row.longitude = c["lon"]
        row.sources = c["sources"]
        row.flags = flags
    if not dry_run:
        db.commit()
    return summary
