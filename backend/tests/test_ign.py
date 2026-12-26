import httpx
import pytest
import respx

from ign import ISOCHRONE_URL, ROUTE_URL, fetch_seconds, fetch_zone

HOME = (48.8795, 2.3275)
WORK = (48.855, 2.359)
SQUARE = {"type": "Polygon", "coordinates": [[[2, 48], [3, 48], [3, 49], [2, 48]]]}


@respx.mock
@pytest.mark.parametrize(("mode", "profile"), [("walk", "pedestrian"), ("drive", "car")])
async def test_fetch_zone_is_about_trips_towards_the_workplace(mode, profile) -> None:
    route = respx.get(ISOCHRONE_URL).mock(
        return_value=httpx.Response(200, json={"geometry": SQUARE})
    )
    async with httpx.AsyncClient() as client:
        assert await fetch_zone(client, *WORK, 45, mode) == SQUARE
    params = route.calls.last.request.url.params
    assert params["point"] == "2.359,48.855"
    assert params["profile"] == profile
    assert (params["costValue"], params["timeUnit"]) == ("45", "minute")
    assert params["direction"] == "arrival"


@respx.mock
async def test_fetch_seconds_converts_minutes() -> None:
    route = respx.get(ROUTE_URL).mock(return_value=httpx.Response(200, json={"duration": 12.5}))
    async with httpx.AsyncClient() as client:
        assert await fetch_seconds(client, HOME, WORK, "drive") == 750
    params = route.calls.last.request.url.params
    assert (params["start"], params["end"]) == ("2.3275,48.8795", "2.359,48.855")


@respx.mock
async def test_fetch_seconds_is_none_without_a_path() -> None:
    respx.get(ROUTE_URL).mock(
        return_value=httpx.Response(404, json={"error": {"message": " No path found "}})
    )
    async with httpx.AsyncClient() as client:
        assert await fetch_seconds(client, HOME, WORK, "walk") is None


@respx.mock
async def test_fetch_seconds_raises_on_an_outage() -> None:
    respx.get(ROUTE_URL).mock(return_value=httpx.Response(503))
    async with httpx.AsyncClient() as client:
        with pytest.raises(httpx.HTTPStatusError):
            await fetch_seconds(client, HOME, WORK, "walk")
