from collections.abc import Callable
from datetime import datetime, timezone
from urllib.parse import parse_qs

import httpx
import pytest
import respx

from ign import ROUTE_URL
from main import (
    GEOAPIFY_API_KEY,
    GEOCODE_URL,
    ISOLINE_URL,
    PLACES_URL,
    ROUTING_URL,
    _geoapify_feature_to_poi,
    validate_mode,
)
from overpass import OVERPASS_URL
from transitous import PLAN_URL

GEOCODE_MATCH = {
    "features": [
        {
            "geometry": {"coordinates": [2.3522, 48.8566]},
            "properties": {"formatted": "Paris, France"},
        }
    ]
}


def test_validate_mode_accepts_known_modes() -> None:
    for mode in ["transit", "walk", "bicycle", "drive"]:
        validate_mode(mode)


def test_validate_mode_rejects_unknown_mode() -> None:
    with pytest.raises(Exception):
        validate_mode("teleport")


def test_geoapify_feature_to_poi_captures_sport_tag() -> None:
    feature = {
        "properties": {
            "categories": ["sport", "sport.pitch"],
            "datasource": {"raw": {"sport": "tennis"}},
        },
        "geometry": {"coordinates": [2.36, 48.86]},
    }
    poi = _geoapify_feature_to_poi(feature, ["sport"])
    assert poi["sport"] == "tennis"


def test_geoapify_feature_to_poi_sport_is_none_when_tag_absent() -> None:
    feature = {
        "properties": {"categories": ["sport", "sport.fitness"]},
        "geometry": {"coordinates": [2.36, 48.86]},
    }
    poi = _geoapify_feature_to_poi(feature, ["sport"])
    assert poi["sport"] is None


@respx.mock
def test_zone_requires_auth(client) -> None:
    resp = client.get("/zone", params={"address": "Paris", "minutes": 15})
    assert resp.status_code == 401


@respx.mock
def test_zone_rejects_invalid_token(client) -> None:
    resp = client.get(
        "/zone",
        params={"address": "Paris", "minutes": 15},
        headers={"Authorization": "Bearer not-a-real-token"},
    )
    assert resp.status_code == 401


@respx.mock
def test_zone_rejects_minutes_out_of_range(client, auth_headers) -> None:
    headers = auth_headers()
    resp = client.get(
        "/zone", params={"address": "Paris", "minutes": 0}, headers=headers
    )
    assert resp.status_code == 400

    resp = client.get(
        "/zone", params={"address": "Paris", "minutes": 61}, headers=headers
    )
    assert resp.status_code == 400


@respx.mock
def test_zone_rejects_unknown_mode(client, auth_headers) -> None:
    resp = client.get(
        "/zone",
        params={"address": "Paris", "minutes": 15, "mode": "teleport"},
        headers=auth_headers(),
    )
    assert resp.status_code == 400


@respx.mock
def test_zone_returns_404_for_unknown_address(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json={"features": []}))
    resp = client.get(
        "/zone",
        params={"address": "Nowhereville", "minutes": 15},
        headers=auth_headers(),
    )
    assert resp.status_code == 404


@respx.mock
def test_zone_happy_path(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    respx.get(ISOLINE_URL).mock(
        return_value=httpx.Response(200, json={"features": [{"type": "Feature"}]})
    )

    resp = client.get(
        "/zone",
        params={"address": "Paris", "minutes": 15, "mode": "bicycle"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["resolved_address"] == "Paris, France"
    assert body["lat"] == 48.8566
    assert body["lon"] == 2.3522
    assert body["isochrone"]["features"][0]["type"] == "Feature"

    isoline_request = respx.calls.last.request
    assert isoline_request.url.params["mode"] == "bicycle"
    assert isoline_request.url.params["range"] == "900"


@respx.mock
def test_zone_returns_readable_502_when_geoapify_fails(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(500, json={}))
    resp = client.get(
        "/zone", params={"address": "Paris", "minutes": 15}, headers=auth_headers()
    )
    assert resp.status_code == 502
    assert "réessayez" in resp.json()["detail"].lower()


@respx.mock
def test_zone_returns_readable_502_when_geoapify_is_unreachable(
    client, auth_headers
) -> None:
    respx.get(GEOCODE_URL).mock(side_effect=httpx.ConnectTimeout("timeout"))
    resp = client.get(
        "/zone", params={"address": "Paris", "minutes": 15}, headers=auth_headers()
    )
    assert resp.status_code == 502


@respx.mock
def test_zone_returns_503_when_geoapify_quota_is_exhausted(
    client, auth_headers
) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(429, json={}))
    resp = client.get(
        "/zone", params={"address": "Paris", "minutes": 15}, headers=auth_headers()
    )
    assert resp.status_code == 503
    assert "demain" in resp.json()["detail"]


@respx.mock
def test_upstream_failure_never_logs_the_api_key(client, auth_headers, caplog) -> None:
    respx.get(GEOCODE_URL).mock(
        return_value=httpx.Response(400, text=f"bad key {GEOAPIFY_API_KEY}")
    )
    client.get("/zone", params={"address": "Paris", "minutes": 15}, headers=auth_headers())
    # The failure must still be diagnosable from the logs (status + reason)...
    assert "400" in caplog.text
    assert "bad key" in caplog.text
    # ...without the key, which httpx embeds in the request URL.
    assert GEOAPIFY_API_KEY not in caplog.text


@respx.mock
def test_truncated_upstream_reason_never_logs_part_of_the_api_key(
    client, auth_headers, caplog
) -> None:
    # The key straddles the truncation point of the logged reason.
    respx.get(GEOCODE_URL).mock(
        return_value=httpx.Response(400, text="x" * 296 + GEOAPIFY_API_KEY)
    )
    client.get("/zone", params={"address": "Paris", "minutes": 15}, headers=auth_headers())
    assert "x" + GEOAPIFY_API_KEY[:4] not in caplog.text


HOUSING_PARAMS = {
    "address": "Paris",
    "work1_lat": 48.85,
    "work1_lon": 2.35,
    "work2_lat": 48.86,
    "work2_lon": 2.36,
}


class _Routes:
    def __init__(self, *routes: respx.Route) -> None:
        self._routes = routes

    @property
    def call_count(self) -> int:
        return sum(route.call_count for route in self._routes)


def _mock_routing(times: dict[tuple[str, str], httpx.Response | int]) -> _Routes:
    """Seconds, or a response, by (workplace latitude, mode), from whichever
    service answers for this mode. Anything else fails the test."""

    def answer(to_lat: str, mode: str, body: Callable[[int], dict]) -> httpx.Response:
        value = times[(to_lat, mode)]
        return value if isinstance(value, httpx.Response) else httpx.Response(200, json=body(value))

    def geoapify(request: httpx.Request) -> httpx.Response:
        params = request.url.params
        to_lat = params["waypoints"].split("|")[1].split(",")[0]
        return answer(
            to_lat, params["mode"], lambda s: {"features": [{"properties": {"time": s}}]}
        )

    def ign(request: httpx.Request) -> httpx.Response:
        params = request.url.params
        mode = {"pedestrian": "walk", "car": "drive"}[params["profile"]]
        return answer(params["end"].split(",")[1], mode, lambda s: {"duration": s / 60})

    def timetable(request: httpx.Request) -> httpx.Response:
        to_lat = request.url.params["toPlace"].split(",")[0]
        start, end = "2027-01-05T07:30:00Z", "2027-01-05T07:55:00Z"
        ride = {"mode": "BUS", "startTime": start, "endTime": end, "duration": 60}
        ride |= {"from": {"name": "A"}, "to": {"name": "B"}}
        trip = {"startTime": start, "endTime": end, "transfers": 0, "legs": [ride]}
        return answer(to_lat, "transit", lambda s: {"itineraries": [{**trip, "duration": s}]})

    return _Routes(
        respx.get(ROUTING_URL).mock(side_effect=geoapify),
        respx.get(ROUTE_URL).mock(side_effect=ign),
        respx.get(PLAN_URL).mock(side_effect=timetable),
    )


NO_ROUTE = httpx.Response(200, json={"features": []})
TOO_FAR = httpx.Response(400, json={"message": "Path distance exceeds the max distance limit"})


@respx.mock
def test_housing_uses_each_workplaces_own_modes(client, auth_headers) -> None:
    geocode_route = respx.get(GEOCODE_URL).mock(
        return_value=httpx.Response(200, json=GEOCODE_MATCH)
    )
    routing = _mock_routing({("48.85", "bicycle"): 600, ("48.86", "transit"): 2400})
    resp = client.get(
        "/housing",
        params={**HOUSING_PARAMS, "modes1": "bicycle", "modes2": "transit"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    assert resp.json()["time_to_work1_minutes"] == 10
    assert resp.json()["time_to_work2_minutes"] == 40
    # Only the trips that matter: no transit to work 1, no bicycle to work 2.
    assert routing.call_count == 2
    assert geocode_route.call_count == 1


@respx.mock
def test_housing_keeps_the_best_time_across_modes(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    _mock_routing(
        {
            ("48.85", "walk"): 1500,
            ("48.85", "transit"): 900,
            ("48.86", "walk"): 600,
            ("48.86", "transit"): 2400,
        }
    )
    resp = client.get(
        "/housing",
        params={**HOUSING_PARAMS, "modes1": "walk,transit", "modes2": "walk,transit"},
        headers=auth_headers(),
    )
    assert resp.json()["time_to_work1_minutes"] == 15
    assert resp.json()["time_to_work2_minutes"] == 10


@respx.mock
@pytest.mark.parametrize("failure", [NO_ROUTE, TOO_FAR])
def test_housing_ignores_a_mode_without_route_when_another_works(
    client, auth_headers, failure
) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    _mock_routing(
        {
            ("48.85", "walk"): failure,
            ("48.85", "transit"): 900,
            ("48.86", "transit"): 1200,
        }
    )
    resp = client.get(
        "/housing",
        params={**HOUSING_PARAMS, "modes1": "walk,transit", "modes2": "transit"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    assert resp.json()["time_to_work1_minutes"] == 15


@respx.mock
def test_housing_names_the_workplace_without_any_route(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    _mock_routing({("48.85", "transit"): 900, ("48.86", "walk"): TOO_FAR})
    resp = client.get(
        "/housing",
        params={**HOUSING_PARAMS, "modes1": "transit", "modes2": "walk"},
        headers=auth_headers(),
    )
    assert resp.status_code == 404
    assert "lieu 2" in resp.json()["detail"]


@respx.mock
def test_housing_does_not_hide_an_outage_behind_a_working_mode(
    client, auth_headers
) -> None:
    # A quota or outage error is not "no route": returning the other mode's time
    # would silently show a trip that is not the best one.
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    _mock_routing(
        {
            ("48.85", "walk"): httpx.Response(429, json={}),
            ("48.85", "transit"): 900,
            ("48.86", "transit"): 1200,
        }
    )
    resp = client.get(
        "/housing",
        params={**HOUSING_PARAMS, "modes1": "walk,transit", "modes2": "transit"},
        headers=auth_headers(),
    )
    assert resp.status_code == 503


@respx.mock
@pytest.mark.parametrize("modes", ["teleport", "walk,teleport", "", "walk,"])
def test_housing_rejects_invalid_mode_lists(client, auth_headers, modes) -> None:
    resp = client.get(
        "/housing",
        params={**HOUSING_PARAMS, "modes1": modes, "modes2": "walk"},
        headers=auth_headers(),
    )
    assert resp.status_code == 400


@respx.mock
def test_housing_counts_a_repeated_mode_once(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    routing = _mock_routing({("48.85", "walk"): 600, ("48.86", "walk"): 600})
    client.get(
        "/housing",
        params={**HOUSING_PARAMS, "modes1": "walk," * 50 + "walk", "modes2": "walk"},
        headers=auth_headers(),
    )
    assert routing.call_count == 2


@respx.mock
def test_housing_returns_404_when_no_route_exists(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    respx.get(PLAN_URL).mock(return_value=httpx.Response(200, json={"itineraries": []}))
    resp = client.get(
        "/housing",
        params={
            "address": "Paris",
            "work1_lat": 48.85,
            "work1_lon": 2.35,
            "work2_lat": 48.86,
            "work2_lon": 2.36,
        },
        headers=auth_headers(),
    )
    assert resp.status_code == 404
    assert "itinéraire" in resp.json()["detail"]


@respx.mock
def test_housing_requires_auth(client) -> None:
    resp = client.get(
        "/housing",
        params={
            "address": "Paris",
            "work1_lat": 48.85,
            "work1_lon": 2.35,
            "work2_lat": 48.86,
            "work2_lon": 2.36,
        },
    )
    assert resp.status_code == 401


@respx.mock
def test_housing_rejects_unknown_mode(client, auth_headers) -> None:
    resp = client.get(
        "/housing",
        params={
            "address": "Paris",
            "work1_lat": 48.85,
            "work1_lon": 2.35,
            "work2_lat": 48.86,
            "work2_lon": 2.36,
            "mode": "teleport",
        },
        headers=auth_headers(),
    )
    assert resp.status_code == 400


@respx.mock
def test_housing_happy_path(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    respx.get(ROUTING_URL).mock(
        return_value=httpx.Response(
            200, json={"features": [{"properties": {"time": 900}}]}
        )
    )

    resp = client.get(
        "/housing",
        params={
            "address": "Paris",
            "work1_lat": 48.85,
            "work1_lon": 2.35,
            "work2_lat": 48.86,
            "work2_lon": 2.36,
            "mode": "bicycle",
        },
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["time_to_work1_minutes"] == 15
    assert body["time_to_work2_minutes"] == 15

    routing_request = respx.calls.last.request
    assert routing_request.url.params["mode"] == "bicycle"


@respx.mock
def test_pois_requires_auth(client) -> None:
    resp = client.get("/pois", params={"bbox": "2.3,48.8,2.4,48.9", "groups": "sport"})
    assert resp.status_code == 401


@respx.mock
def test_pois_rejects_unknown_group(client, auth_headers) -> None:
    resp = client.get(
        "/pois",
        params={"bbox": "2.3,48.8,2.4,48.9", "groups": "not_a_group"},
        headers=auth_headers(),
    )
    assert resp.status_code == 400


@respx.mock
def test_pois_rejects_invalid_bbox(client, auth_headers) -> None:
    resp = client.get(
        "/pois",
        params={"bbox": "2.3,48.8,2.4", "groups": "sport"},
        headers=auth_headers(),
    )
    assert resp.status_code == 400


@respx.mock
def test_pois_happy_path(client, auth_headers) -> None:
    geoapify_route = respx.get(PLACES_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "features": [
                    {
                        "properties": {
                            "name": "École Jules Ferry",
                            "categories": ["education", "education.school"],
                        },
                        "geometry": {"coordinates": [2.35, 48.85]},
                    },
                    {
                        "properties": {
                            "categories": ["sport", "sport.pitch"],
                            "datasource": {"raw": {"sport": "soccer"}},
                        },
                        "geometry": {"coordinates": [2.36, 48.86]},
                    },
                ]
            },
        )
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.3,48.8,2.4,48.9", "groups": "education,sport"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["pois"]) == 2
    assert body["pois"][0] == {
        "lat": 48.85,
        "lon": 2.35,
        "name": "École Jules Ferry",
        "group": "education",
        "sport": None,
    }
    assert body["pois"][1] == {
        "lat": 48.86,
        "lon": 2.36,
        "name": None,
        "group": "sport",
        "sport": "soccer",
    }

    request = geoapify_route.calls.last.request
    assert "education.school" in request.url.params["categories"]
    assert "sport.pitch" in request.url.params["categories"]
    assert request.url.params["filter"] == "rect:2.3,48.8,2.4,48.9"
    assert request.url.params["limit"] == "500"


@respx.mock
def test_pois_handles_pre_existing_cached_tiles_without_sport_field(
    client, auth_headers, fake_pool
) -> None:
    # bbox "2.35,48.85,2.36,48.86" maps to exactly tile (235, 4885) (see
    # poi_tiles.tile_for_point/bbox_to_tiles) — pre-caching only that tile
    # means missing_tiles is empty, so the endpoint never attempts a live
    # Geoapify/Overpass fetch. No respx routes are registered on purpose:
    # if the implementation regressed and tried a live call anyway, respx
    # would raise on the unmocked request instead of silently succeeding.
    fake_pool.rows[(235, 4885, "sport")] = {
        "pois": [
            {"lat": 48.855, "lon": 2.355, "name": "Vieux Gymnase", "group": "sport"}
        ],
        "fetched_at": datetime.now(timezone.utc),
    }

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.36,48.86", "groups": "sport"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    assert resp.json()["pois"] == [
        {
            "lat": 48.855,
            "lon": 2.355,
            "name": "Vieux Gymnase",
            "group": "sport",
            "sport": None,
        }
    ]


@respx.mock
def test_pois_merges_geoapify_and_overpass_without_duplicates(
    client, auth_headers, fake_pool
) -> None:
    respx.get(PLACES_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "features": [
                    {
                        "properties": {
                            "name": "Pharmacie du Village",
                            "categories": ["healthcare", "healthcare.pharmacy"],
                            "datasource": {
                                "raw": {"osm_id": 603506496, "osm_type": "n"}
                            },
                        },
                        "geometry": {"coordinates": [2.3538958, 48.8591061]},
                    }
                ]
            },
        )
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "elements": [
                    {
                        "type": "node",
                        "id": 603506496,
                        "lat": 48.8591061,
                        "lon": 2.3538958,
                        "tags": {"amenity": "pharmacy", "name": "Pharmacie du Village"},
                    },
                    {
                        "type": "node",
                        "id": 999,
                        "lat": 48.86,
                        "lon": 2.36,
                        "tags": {"amenity": "cafe", "name": "Café Overpass"},
                    },
                ]
            },
        )
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.37,48.87", "groups": "health,catering"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    body = resp.json()
    names = {poi["name"] for poi in body["pois"]}
    assert names == {"Pharmacie du Village", "Café Overpass"}
    assert len(body["pois"]) == 2  # the shared pharmacy is not duplicated


@respx.mock
def test_pois_does_not_cache_tiles_when_overpass_fails(
    client, auth_headers, fake_pool
) -> None:
    respx.get(PLACES_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "features": [
                    {
                        "properties": {
                            "name": "Pharmacie du Village",
                            "categories": ["healthcare", "healthcare.pharmacy"],
                        },
                        "geometry": {"coordinates": [2.3538958, 48.8591061]},
                    }
                ]
            },
        )
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(500, text="server too busy")
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.37,48.87", "groups": "health"},
        headers=auth_headers(),
    )

    assert resp.status_code == 200
    body = resp.json()
    assert [poi["name"] for poi in body["pois"]] == ["Pharmacie du Village"]
    assert body["partial"] is True
    # Overpass failed for this batch — nothing should have been persisted,
    # so the tiles stay misses and get retried live on the next request.
    assert fake_pool.rows == {}


@respx.mock
def test_pois_only_searches_the_requested_groups(client, auth_headers) -> None:
    geoapify_route = respx.get(PLACES_URL).mock(
        return_value=httpx.Response(200, json={"features": []})
    )
    overpass_route = respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.37,48.87", "groups": "parks,commerce"},
        headers=auth_headers(),
    )

    assert resp.json() == {"pois": [], "partial": False}
    # Geoapify's 500 results are not shared with groups nobody asked for.
    categories = geoapify_route.calls.last.request.url.params["categories"].split(",")
    assert set(categories) == {
        "leisure.park",
        "leisure.playground",
        "commercial.supermarket",
        "commercial.convenience",
        "commercial.food_and_drink",
        "commercial.marketplace",
    }
    query = parse_qs(overpass_route.calls.last.request.content.decode())["data"][0]
    assert "supermarket" in query and "playground" in query
    assert "restaurant" not in query and "public_transport" not in query


@respx.mock
def test_pois_only_fetches_the_group_missing_from_the_cache(
    client, auth_headers, fake_pool
) -> None:
    geoapify_route = respx.get(PLACES_URL).mock(
        return_value=httpx.Response(200, json={"features": []})
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )
    fake_pool.rows[(235, 4885, "parks")] = {
        "pois": [{"lat": 48.855, "lon": 2.355, "name": "Square", "group": "parks"}],
        "fetched_at": datetime.now(timezone.utc),
    }

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.36,48.86", "groups": "parks,health"},
        headers=auth_headers(),
    )

    assert [poi["name"] for poi in resp.json()["pois"]] == ["Square"]
    categories = geoapify_route.calls.last.request.url.params["categories"]
    assert "healthcare" in categories and "leisure" not in categories
    assert set(fake_pool.rows) == {(235, 4885, "parks"), (235, 4885, "health")}


@respx.mock
def test_pois_leaves_out_a_place_that_belongs_to_a_group_not_requested(
    client, auth_headers
) -> None:
    # A park that is also a tourist attraction is a park (see POI_GROUPS'
    # order). Shown under "culture" too, it would be on the map twice once both
    # groups are loaded one after the other.
    respx.get(PLACES_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "features": [
                    {
                        "properties": {
                            "name": "Jardin",
                            "categories": ["leisure.park", "tourism.sights"],
                        },
                        "geometry": {"coordinates": [2.355, 48.855]},
                    }
                ]
            },
        )
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "elements": [
                    {
                        "type": "node",
                        "id": 1,
                        "lat": 48.855,
                        "lon": 2.355,
                        "tags": {"leisure": "park", "tourism": "attraction"},
                    }
                ]
            },
        )
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.36,48.86", "groups": "culture"},
        headers=auth_headers(),
    )
    assert resp.json()["pois"] == []


@respx.mock
def test_pois_partial_cache_hit_does_not_duplicate_pois_from_cached_tiles(
    client, auth_headers, fake_pool
) -> None:
    # Requested bbox "2.35,48.85,2.38,48.86" splits into 3 tiles along lon:
    # (235, 4885), (236, 4885), (237, 4885). Pre-cache only the middle one —
    # missing_tiles is then the two non-contiguous outer tiles, so
    # tiles_bbox(missing_tiles) re-covers the middle (already-cached) tile's
    # area too (its bounding rect spans all three). Geoapify/Overpass query
    # that rect and legitimately return the POI that physically sits in the
    # cached tile — it must not be added to the response a second time.
    fake_pool.rows[(236, 4885, "catering")] = {
        "pois": [
            {"lat": 48.855, "lon": 2.365, "name": "Café Déjà Vu", "group": "catering"}
        ],
        "fetched_at": datetime.now(timezone.utc),
    }

    respx.get(PLACES_URL).mock(return_value=httpx.Response(200, json={"features": []}))
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "elements": [
                    {
                        # Falls inside the already-cached middle tile — the
                        # bug re-added this to the response even though it
                        # isn't a real miss.
                        "type": "node",
                        "id": 1,
                        "lat": 48.855,
                        "lon": 2.365,
                        "tags": {"amenity": "cafe", "name": "Café Déjà Vu"},
                    },
                    {
                        # Falls inside a genuinely missing tile (237) — must
                        # still show up exactly once.
                        "type": "node",
                        "id": 2,
                        "lat": 48.855,
                        "lon": 2.375,
                        "tags": {"amenity": "cafe", "name": "Truly Fresh Café"},
                    },
                ]
            },
        )
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.38,48.86", "groups": "catering"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    body = resp.json()
    names = [poi["name"] for poi in body["pois"]]
    assert names.count("Café Déjà Vu") == 1
    assert names.count("Truly Fresh Café") == 1
    assert len(body["pois"]) == 2


@respx.mock
def test_pois_quota_only_charged_on_real_cache_miss(
    client, auth_headers, fake_pool
) -> None:
    respx.get(PLACES_URL).mock(return_value=httpx.Response(200, json={"features": []}))
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )
    headers = auth_headers()

    # A fixed bbox would be a cache hit from the 2nd call onward (even an
    # empty result gets cached), so it would never actually charge quota
    # past call 1 — vary the bbox per iteration to force a genuine cache
    # miss (and a real Geoapify call) on all 200 iterations.
    for i in range(200):
        offset = i * 0.02
        resp = client.get(
            "/pois",
            params={
                "bbox": f"{2.35 + offset},{48.85 + offset},{2.37 + offset},{48.87 + offset}",
                "groups": "health",
            },
            headers=headers,
        )
        assert resp.status_code == 200

    # 201st call is also a fresh bbox (cache miss) and still hits Geoapify,
    # proving quota is charged once per request-with-a-miss, not once per
    # tile (a 100+-tile bbox would otherwise have exhausted the 200/day
    # budget well before this point).
    resp = client.get(
        "/pois",
        params={"bbox": "9.0,9.0,9.02,9.02", "groups": "health"},
        headers=headers,
    )
    assert resp.status_code == 429
    # Same error contract as /zone and /housing's shared-limit decorator
    # (see test_rate_limit_is_shared_across_endpoints), not a bare
    # HTTPException with a different body shape.
    assert resp.json()["error"].startswith("Rate limit exceeded")


@respx.mock
def test_pois_second_call_on_same_bbox_does_not_hit_geoapify(
    client, auth_headers, fake_pool
) -> None:
    geoapify_route = respx.get(PLACES_URL).mock(
        return_value=httpx.Response(200, json={"features": []})
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )
    headers = auth_headers()

    client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.37,48.87", "groups": "health"},
        headers=headers,
    )
    assert geoapify_route.call_count == 1

    client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.37,48.87", "groups": "health"},
        headers=headers,
    )
    assert geoapify_route.call_count == 1  # second call served entirely from cache


@respx.mock
def test_pois_falls_back_to_live_fetch_without_cache_pool(client, auth_headers) -> None:
    # No fake_pool fixture used here: main._db_pool stays at its default
    # (None, since DATABASE_URL is unset in the test environment).
    respx.get(PLACES_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "features": [
                    {
                        "properties": {
                            "name": "École Jules Ferry",
                            "categories": ["education.school"],
                        },
                        "geometry": {"coordinates": [2.35, 48.85]},
                    }
                ]
            },
        )
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.3,48.8,2.4,48.9", "groups": "education"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    assert resp.json()["pois"] == [
        {"lat": 48.85, "lon": 2.35, "name": "École Jules Ferry", "group": "education", "sport": None}
    ]


def test_get_current_user_id_returns_none_without_header(client) -> None:
    from fastapi import Request
    from main import get_current_user_id

    scope = {"type": "http", "headers": []}
    request = Request(scope)
    assert get_current_user_id(request) is None


def test_get_current_user_id_returns_sub_for_valid_token(client, auth_headers) -> None:
    from fastapi import Request
    from main import get_current_user_id

    headers = auth_headers("22222222-2222-2222-2222-222222222222")
    scope = {
        "type": "http",
        "headers": [(b"authorization", headers["Authorization"].encode())],
    }
    request = Request(scope)
    assert get_current_user_id(request) == "22222222-2222-2222-2222-222222222222"


def test_get_current_user_id_returns_none_for_invalid_token() -> None:
    from fastapi import Request
    from main import get_current_user_id

    scope = {
        "type": "http",
        "headers": [(b"authorization", b"Bearer not-a-real-token")],
    }
    request = Request(scope)
    assert get_current_user_id(request) is None


@respx.mock
def test_zone_authenticated_requests_succeed(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    respx.get(ISOLINE_URL).mock(
        return_value=httpx.Response(200, json={"features": [{"type": "Feature"}]})
    )
    headers = auth_headers()

    for _ in range(30):
        resp = client.get(
            "/zone",
            params={"address": "Paris", "minutes": 15, "mode": "bicycle"},
            headers=headers,
        )
        assert resp.status_code == 200


@respx.mock
def test_rate_limit_is_shared_across_endpoints(client, auth_headers) -> None:
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    respx.get(ISOLINE_URL).mock(
        return_value=httpx.Response(200, json={"features": [{"type": "Feature"}]})
    )
    respx.get(PLACES_URL).mock(return_value=httpx.Response(200, json={"features": []}))
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )
    headers = auth_headers()

    for _ in range(150):
        resp = client.get(
            "/zone",
            params={"address": "Paris", "minutes": 15, "mode": "bicycle"},
            headers=headers,
        )
        assert resp.status_code == 200
    for i in range(50):
        offset = i * 0.02
        resp = client.get(
            "/pois",
            params={
                "bbox": f"{2.3 + offset},{48.8 + offset},{2.4 + offset},{48.9 + offset}",
                "groups": "sport",
            },
            headers=headers,
        )
        assert resp.status_code == 200

    resp = client.get(
        "/zone",
        params={"address": "Paris", "minutes": 15, "mode": "bicycle"},
        headers=headers,
    )
    assert resp.status_code == 429
