import itertools
from datetime import datetime, timedelta, timezone

import pytest

from poi_cache import get_cached_pois, upsert_pois


class _FakeRecord(dict):
    """Mimics asyncpg.Record enough for our access pattern (record["col"])."""


class _FakePool:
    def __init__(self) -> None:
        self.rows: dict[tuple[int, int, str], dict] = {}
        self.acquire_calls = 0

    def acquire(self):
        self.acquire_calls += 1
        return _FakeConnection(self)


class _FakeConnection:
    def __init__(self, pool: _FakePool) -> None:
        self._pool = pool

    async def __aenter__(self) -> "_FakeConnection":
        return self

    async def __aexit__(self, *exc: object) -> None:
        return None

    async def fetch(
        self, query: str, tile_xs: list[int], tile_ys: list[int], groups: list[str]
    ):
        records = []
        for (x, y), group in itertools.product(zip(tile_xs, tile_ys), groups):
            row = self._pool.rows.get((x, y, group))
            if row is not None:
                records.append(
                    _FakeRecord(
                        tile_x=x,
                        tile_y=y,
                        poi_group=group,
                        pois=row["pois"],
                        fetched_at=row["fetched_at"],
                    )
                )
        return records

    async def executemany(self, query: str, args: list[tuple]) -> None:
        for tile_x, tile_y, group, pois, fetched_at in args:
            self._pool.rows[(tile_x, tile_y, group)] = {
                "pois": pois,
                "fetched_at": fetched_at,
            }


PARK = {"lat": 48.85, "lon": 2.35, "name": None, "group": "parks"}


@pytest.mark.asyncio
async def test_get_cached_pois_returns_none_when_pool_is_none() -> None:
    result = await get_cached_pois(None, [(1, 1)], ["parks"])
    assert result == {(1, 1, "parks"): None}


@pytest.mark.asyncio
async def test_get_cached_pois_returns_none_for_missing_tile() -> None:
    result = await get_cached_pois(_FakePool(), [(1, 1)], ["parks"])
    assert result == {(1, 1, "parks"): None}


@pytest.mark.asyncio
async def test_upsert_then_get_returns_cached_pois() -> None:
    pool = _FakePool()
    await upsert_pois(pool, {(1, 1, "parks"): [PARK]})

    result = await get_cached_pois(pool, [(1, 1)], ["parks"])
    assert result == {(1, 1, "parks"): [PARK]}


@pytest.mark.asyncio
async def test_a_group_is_cached_apart_from_the_others() -> None:
    pool = _FakePool()
    await upsert_pois(pool, {(1, 1, "parks"): [PARK], (1, 1, "culture"): []})

    result = await get_cached_pois(pool, [(1, 1)], ["parks", "culture", "health"])
    # "Searched, nothing there" is not the same as "never searched".
    assert result == {
        (1, 1, "parks"): [PARK],
        (1, 1, "culture"): [],
        (1, 1, "health"): None,
    }


@pytest.mark.asyncio
async def test_get_cached_pois_treats_expired_tile_as_miss() -> None:
    pool = _FakePool()
    stale = datetime.now(timezone.utc) - timedelta(days=31)
    pool.rows[(1, 1, "parks")] = {"pois": [PARK], "fetched_at": stale}

    result = await get_cached_pois(pool, [(1, 1)], ["parks"])
    assert result == {(1, 1, "parks"): None}


@pytest.mark.asyncio
async def test_get_cached_pois_keeps_fresh_tile() -> None:
    pool = _FakePool()
    fresh = datetime.now(timezone.utc) - timedelta(days=29)
    pool.rows[(1, 1, "parks")] = {"pois": [PARK], "fetched_at": fresh}

    result = await get_cached_pois(pool, [(1, 1)], ["parks"])
    assert result == {(1, 1, "parks"): [PARK]}


@pytest.mark.asyncio
async def test_upsert_pois_is_noop_when_pool_is_none() -> None:
    await upsert_pois(None, {(1, 1, "parks"): []})  # must not raise
