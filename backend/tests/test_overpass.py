import httpx
import pytest
import respx

from overpass import OVERPASS_URL, _build_query, fetch_overpass_pois

GROUPS = ["health", "sport"]

OVERPASS_RESPONSE = {
    "elements": [
        {
            "type": "node",
            "id": 603506496,
            "lat": 48.8591061,
            "lon": 2.3538958,
            "tags": {"amenity": "pharmacy", "name": "Pharmacie du Village"},
        },
        {
            "type": "way",
            "id": 12345,
            "center": {"lat": 48.86, "lon": 2.36},
            "tags": {"leisure": "pitch"},
        },
    ]
}


def test_build_query_only_asks_for_the_given_groups() -> None:
    query = _build_query("2.30,48.80,2.40,48.90", ["parks"])
    # Large parks are relations, not only ways.
    assert query == (
        "[out:json][timeout:25];("
        'nwr["leisure"="park"](48.8,2.3,48.9,2.4);'
        'nwr["leisure"="playground"](48.8,2.3,48.9,2.4);'
        ");out center;"
    )


def test_build_query_leaves_out_stop_relations() -> None:
    # They only group stops that are already in the results.
    query = _build_query("2.30,48.80,2.40,48.90", ["public_transport"])
    assert 'nw["public_transport"](48.8,2.3,48.9,2.4);' in query


@pytest.mark.asyncio
@respx.mock
async def test_fetch_overpass_pois_maps_tags_to_groups() -> None:
    route = respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json=OVERPASS_RESPONSE)
    )
    async with httpx.AsyncClient() as client:
        result = await fetch_overpass_pois(client, "2.30,48.80,2.40,48.90", GROUPS)

    assert len(result) == 2
    assert route.calls.last.request.headers["user-agent"] == "the-good-spot-dev (github.com/St4r4x/the-good-spot)"
    pharmacy = next(p for p in result if p["osm_id"] == 603506496)
    assert pharmacy == {
        "lat": 48.8591061,
        "lon": 2.3538958,
        "name": "Pharmacie du Village",
        "group": "health",
        "source": "overpass",
        "osm_id": 603506496,
        "osm_type": "node",
        "sport": None,
    }
    pitch = next(p for p in result if p["osm_id"] == 12345)
    assert pitch["group"] == "sport"
    assert pitch["lat"] == 48.86 and pitch["lon"] == 2.36
    assert pitch["name"] is None
    assert pitch["sport"] is None


@pytest.mark.asyncio
@respx.mock
async def test_fetch_overpass_pois_returns_none_on_timeout() -> None:
    respx.post(OVERPASS_URL).mock(side_effect=httpx.TimeoutException("timed out"))
    async with httpx.AsyncClient() as client:
        result = await fetch_overpass_pois(client, "2.30,48.80,2.40,48.90", GROUPS)
    assert result is None


@pytest.mark.asyncio
@respx.mock
async def test_fetch_overpass_pois_returns_none_on_http_error() -> None:
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(500, text="server too busy")
    )
    async with httpx.AsyncClient() as client:
        result = await fetch_overpass_pois(client, "2.30,48.80,2.40,48.90", GROUPS)
    assert result is None


@pytest.mark.asyncio
@respx.mock
async def test_fetch_overpass_pois_returns_none_on_invalid_json() -> None:
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, text="<html>not json</html>")
    )
    async with httpx.AsyncClient() as client:
        result = await fetch_overpass_pois(client, "2.30,48.80,2.40,48.90", GROUPS)
    assert result is None


@pytest.mark.asyncio
@respx.mock
async def test_fetch_overpass_pois_captures_sport_tag() -> None:
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "elements": [
                    {
                        "type": "way",
                        "id": 999,
                        "center": {"lat": 48.86, "lon": 2.36},
                        "tags": {"leisure": "pitch", "sport": "tennis"},
                    }
                ]
            },
        )
    )
    async with httpx.AsyncClient() as client:
        result = await fetch_overpass_pois(client, "2.30,48.80,2.40,48.90", GROUPS)
    assert result[0]["sport"] == "tennis"
