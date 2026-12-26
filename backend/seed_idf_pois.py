def split_bbox(bbox: str, cols: int, rows: int) -> list[str]:
    lon1, lat1, lon2, lat2 = (float(p) for p in bbox.split(","))
    lon_step = (lon2 - lon1) / cols
    lat_step = (lat2 - lat1) / rows
    return [
        f"{lon1 + col * lon_step:g},{lat1 + row * lat_step:g},"
        f"{lon1 + (col + 1) * lon_step:g},{lat1 + (row + 1) * lat_step:g}"
        for row in range(rows)
        for col in range(cols)
    ]

import asyncio
import os

import httpx

from overpass import OVERPASS_GROUPS, fetch_overpass_pois
from poi_cache import CacheKey, create_pool, upsert_pois
from poi_tiles import tile_for_point

IDF_BBOX = "1.45,48.12,3.56,49.24"


async def _fetch_with_retry(
    client: httpx.AsyncClient, bbox: str, attempts: int = 3, delay: float = 5
) -> list[dict]:
    for attempt in range(1, attempts + 1):
        pois = await fetch_overpass_pois(client, bbox, list(OVERPASS_GROUPS))
        if pois:
            return pois
        if attempt < attempts:
            print(f"  (empty response, retrying in {delay}s, attempt {attempt}/{attempts})")
            await asyncio.sleep(delay)
    return []


def by_cache_key(pois: list[dict]) -> dict[CacheKey, list[dict]]:
    # Every group of a tile was searched, so the ones without any POI are cached
    # as empty instead of being fetched again later.
    result: dict[CacheKey, list[dict]] = {}
    for poi in pois:
        tile = tile_for_point(poi["lat"], poi["lon"])
        for group in OVERPASS_GROUPS:
            result.setdefault((*tile, group), [])
        result[(*tile, poi["group"])].append(poi)
    return result


async def main() -> None:
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise SystemExit(
            "DATABASE_URL is not set — point it at the local dev Postgres "
            "(see README, section 'Peupler le cache POI local')."
        )

    pool = await create_pool(database_url)
    if pool is None:
        raise SystemExit(f"Could not connect to DATABASE_URL={database_url!r}")

    cells = split_bbox(IDF_BBOX, cols=3, rows=3)
    async with httpx.AsyncClient() as client:
        for i, cell in enumerate(cells, start=1):
            print(f"[{i}/{len(cells)}] fetching {cell}...")
            pois = await _fetch_with_retry(client, cell)

            pois_by_key = by_cache_key(pois)
            await upsert_pois(pool, pois_by_key)
            print(f"  -> {len(pois)} POIs across {len({k[:2] for k in pois_by_key})} tiles")

            if i < len(cells):
                await asyncio.sleep(3)

    await pool.close()
    print("Done.")


if __name__ == "__main__":
    asyncio.run(main())
