"""Add free-licensed photos from Wikimedia Commons to places imported from Wikipedia/Wikidata.

`python -m app.cli import-wiki-images [--dry-run] [--per-place N]` (run inside the backend container so the files land
in the uploads volume).

- Files: the Wikidata image (P18) first, then photos used in the vi/en Wikipedia article. Only files hosted on
  Commons (free licences by Commons policy), JPEG/PNG, at least MIN_WIDTH px wide; maps, flags, logos, icons and
  diagrams are skipped.
- Each photo is stored with its author, licence and Commons file page (`PlaceImage.credit/license/sourceUrl`), which
  the place page shows under the photo. Licences outside ALLOWED_LICENSES are skipped.
- Only places flagged `source:wikipedia` that have no photos yet and no admin edit of their gallery are touched, so a
  re-run never duplicates photos or overrides the admin.
"""

from __future__ import annotations

import html
import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Place, PlaceImage
from app.modules.media.uploads import save_upload
from app.seed.wiki_import import _Http

MIN_WIDTH = 800
THUMB_WIDTH = 2000
SKIP_FILE = re.compile(
    r"map|bản đồ|ban do|locator|location|flag|cờ|logo|icon|emblem|seal|coat|biểu trưng|huy hiệu|symbol|"
    r"diagram|sơ đồ|chart|commons-logo|wiki|\.svg$|\.gif$|\.tif",
    re.IGNORECASE,
)
ALLOWED_LICENSES = re.compile(r"^(cc0|public domain|pd|cc by(-sa)? ?[1-4]\.0|cc by(-sa)?$|attribution)", re.I)


def _plain(value: str | None) -> str:
    """Commons metadata is HTML ('<a href=..>Name</a>'); keep the text."""
    text = re.sub(r"<[^>]+>", "", value or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def _wikidata_image(http: _Http, qid: str) -> list[str]:
    body = http.get(
        "https://www.wikidata.org/w/api.php",
        {"action": "wbgetclaims", "entity": qid, "property": "P18", "format": "json"},
    )
    return [
        "File:" + claim["mainsnak"]["datavalue"]["value"]
        for claim in body.get("claims", {}).get("P18", [])
        if claim.get("mainsnak", {}).get("datavalue")
    ]


def _article_images(http: _Http, url: str) -> list[str]:
    match = re.match(r"https://(vi|en)\.wikipedia\.org/wiki/(.+)$", url)
    if not match:
        return []
    lang, title = match.groups()
    body = http.get(
        f"https://{lang}.wikipedia.org/w/api.php",
        {"action": "query", "titles": title.replace("_", " "), "prop": "images", "imlimit": 50, "format": "json"},
    )
    files: list[str] = []
    for page in body.get("query", {}).get("pages", {}).values():
        files += [image["title"] for image in page.get("images", [])]
    # vi.wikipedia names files "Tập tin:"; Commons accepts "File:".
    return ["File:" + f.split(":", 1)[1] for f in files]


def _commons_info(http: _Http, files: list[str]) -> list[dict[str, Any]]:
    """Usable photos among `files`, in the given order (only files that exist on Commons)."""
    out: dict[str, dict[str, Any]] = {}
    for start in range(0, len(files), 30):
        body = http.get(
            "https://commons.wikimedia.org/w/api.php",
            {
                "action": "query",
                "titles": "|".join(files[start : start + 30]),
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": THUMB_WIDTH,
                "format": "json",
            },
        )
        for page in body.get("query", {}).get("pages", {}).values():
            info = (page.get("imageinfo") or [None])[0]
            if not info or info.get("mime") not in ("image/jpeg", "image/png") or info.get("width", 0) < MIN_WIDTH:
                continue
            meta = info.get("extmetadata", {})
            license_name = _plain(meta.get("LicenseShortName", {}).get("value"))
            if not ALLOWED_LICENSES.match(license_name):
                continue
            out[page["title"]] = {
                "title": page["title"],
                "thumb": info.get("thumburl") or info["url"],
                "author": _plain(meta.get("Artist", {}).get("value")) or _plain(meta.get("Credit", {}).get("value")),
                "license": license_name,
                "page": info.get("descriptionurl"),
            }
    return [out[f] for f in files if f in out]


def _files_for(http: _Http, place: Place) -> list[str]:
    files: list[str] = []
    for source in place.sources or []:
        if "wikidata.org/wiki/Q" in source:
            files += _wikidata_image(http, source.rsplit("/", 1)[-1])
    for source in place.sources or []:
        files += _article_images(http, source)
    seen: set[str] = set()
    unique = []
    for f in files:
        if f not in seen and not SKIP_FILE.search(f):
            seen.add(f)
            unique.append(f)
    return unique


def import_wiki_images(db: Session, per_place: int = 4, dry_run: bool = False) -> dict[str, Any]:
    http = _Http()
    places = db.scalars(select(Place).options(selectinload(Place.images))).all()
    targets = [
        p
        for p in places
        if "source:wikipedia" in (p.flags or []) and not p.images and "images" not in (p.edited_fields or [])
    ]
    summary: dict[str, Any] = {"places": len(targets), "photos": 0, "withPhotos": [], "withoutPhotos": []}
    for place in targets:
        photos = _commons_info(http, _files_for(http, place))[:per_place]
        if not photos:
            summary["withoutPhotos"].append(place.name_vi)
            continue
        summary["withPhotos"].append(f"{place.name_vi} ({len(photos)})")
        summary["photos"] += len(photos)
        if dry_run:
            continue
        for order, photo in enumerate(photos):
            response = http.client.get(photo["thumb"])
            response.raise_for_status()
            url = save_upload(response.content, "places", place.id)
            place.images.append(
                PlaceImage(
                    url=url,
                    alt=f"{place.name_vi}, ảnh {order + 1}",
                    sort_order=order,
                    credit=photo["author"] or None,
                    license=photo["license"],
                    source_url=photo["page"],
                )
            )
        db.commit()
    return summary
