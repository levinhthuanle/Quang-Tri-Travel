"""Download food places of the old Quảng Trị province from Overture Maps (Places theme) to a JSON file.

    uv pip install duckdb   # host only; not a backend dependency
    python backend/scripts/fetch_overture.py [--release 2026-12-16.0] [--out data_clean/external/overture-food.json]

Overture data is CDLA-Permissive-2.0 (mostly from Meta); import it with `python -m app.cli import-overture`.
"""

import argparse
import json
from pathlib import Path

import duckdb

BOX = {"south": 16.30, "west": 106.40, "north": 17.20, "east": 107.45}
FOOD_CATEGORIES = (
    "restaurant",
    "coffee_shop",
    "cafe",
    "casual_eatery",
    "fast_food_restaurant",
    "non_alcoholic_beverage_venue",
    "bar",
    "food_and_drink",
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--release", default="2026-12-16.0")
    parser.add_argument("--out", default="data_clean/external/overture-food.json")
    args = parser.parse_args()

    con = duckdb.connect()
    con.sql("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
    categories = ", ".join(f"'{c}'" for c in FOOD_CATEGORIES)
    rows = con.sql(f"""
        SELECT id, names.primary AS name, basic_category AS category, taxonomy.primary AS taxonomy, confidence,
               operating_status AS status, addresses[1].freeform AS address, addresses[1].country AS country,
               ST_Y(geometry) AS lat, ST_X(geometry) AS lon, phones, websites, socials,
               list_distinct([s.dataset for s in sources]) AS datasets
        FROM read_parquet('s3://overturemaps-us-west-2/release/{args.release}/theme=places/type=place/*',
                          hive_partitioning=1)
        WHERE bbox.xmin BETWEEN {BOX["west"]} AND {BOX["east"]} AND bbox.ymin BETWEEN {BOX["south"]} AND {BOX["north"]}
          AND basic_category IN ({categories})
    """).fetchall()
    columns = [
        "id",
        "name",
        "category",
        "taxonomy",
        "confidence",
        "status",
        "address",
        "country",
        "lat",
        "lon",
        "phones",
        "websites",
        "socials",
        "datasets",
    ]
    records = [dict(zip(columns, row, strict=True)) for row in rows]
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"release": args.release, "records": records}, ensure_ascii=False, indent=1))
    print(f"{len(records)} records -> {out}")


if __name__ == "__main__":
    main()
