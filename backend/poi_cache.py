import json
import logging
from datetime import datetime, timedelta, timezone

import asyncpg

TILE_TTL_DAYS = 30

# Tile x, tile y, POI group.
CacheKey = tuple[int, int, str]

_logger = logging.getLogger(__name__)


async def create_pool(database_url: str | None) -> asyncpg.Pool | None:
    if not database_url:
        return None
    try:
        return await asyncpg.create_pool(database_url)
    except (OSError, asyncpg.PostgresError):
        _logger.warning("Could not connect to DATABASE_URL, running without POI cache")
        return None


async def get_cached_pois(
    pool: asyncpg.Pool | None, tiles: list[tuple[int, int]], groups: list[str]
) -> dict[CacheKey, list[dict] | None]:
    """None for what was never searched, as opposed to an empty list."""
    result: dict[CacheKey, list[dict] | None] = {
        (*tile, group): None for tile in tiles for group in groups
    }
    if pool is None or not result:
        return result

    cutoff = datetime.now(timezone.utc) - timedelta(days=TILE_TTL_DAYS)
    tile_xs = [t[0] for t in tiles]
    tile_ys = [t[1] for t in tiles]
    try:
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                select tile_x, tile_y, poi_group, pois, fetched_at
                from poi_cache
                where (tile_x, tile_y) in (
                    select * from unnest($1::int[], $2::int[])
                )
                and poi_group = any($3::text[])
                """,
                tile_xs,
                tile_ys,
                groups,
            )
    except (OSError, asyncpg.PostgresError):
        _logger.warning("POI cache read failed, falling back to live fetch")
        return result

    for row in rows:
        fetched_at = row["fetched_at"]
        if fetched_at.tzinfo is None:
            fetched_at = fetched_at.replace(tzinfo=timezone.utc)
        if fetched_at < cutoff:
            continue
        pois = row["pois"]
        result[(row["tile_x"], row["tile_y"], row["poi_group"])] = (
            json.loads(pois) if isinstance(pois, str) else pois
        )
    return result


async def upsert_pois(
    pool: asyncpg.Pool | None, pois_by_key: dict[CacheKey, list[dict]]
) -> None:
    if pool is None or not pois_by_key:
        return

    now = datetime.now(timezone.utc)
    args = [(*key, json.dumps(pois), now) for key, pois in pois_by_key.items()]
    try:
        async with pool.acquire() as conn:
            await conn.executemany(
                """
                insert into poi_cache (tile_x, tile_y, poi_group, pois, fetched_at)
                values ($1, $2, $3, $4, $5)
                on conflict (tile_x, tile_y, poi_group)
                do update set pois = excluded.pois, fetched_at = excluded.fetched_at
                """,
                args,
            )
    except (OSError, asyncpg.PostgresError):
        _logger.warning("POI cache write failed, continuing without persisting")
