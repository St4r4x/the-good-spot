"""Which service answers for each travel mode, and what happens when it fails."""

import httpx
import pytest
import respx

import transitous
from ign import ISOCHRONE_URL, ROUTE_URL
from main import GEOCODE_URL, ISOLINE_URL, ROUTING_URL
from tests.test_main import GEOCODE_MATCH, HOUSING_PARAMS
from transitous import ONE_TO_ALL_URL, PLAN_URL

SQUARE = {"type": "Polygon", "coordinates": [[[2, 48], [3, 48], [3, 49], [2, 48]]]}
GEOAPIFY_ZONE = {"type": "FeatureCollection", "features": [{"type": "Feature", "id": "geoapify"}]}
OUTAGES = [
    {"return_value": httpx.Response(503)},
    {"return_value": httpx.Response(200, text="<html>")},
    {"return_value": httpx.Response(200, json={"unexpected": True})},
    {"side_effect": httpx.ConnectTimeout("no answer")},
]
METRO_TRIP = {
    "duration": 1200,
    "startTime": "2027-01-05T07:30:00Z",
    "endTime": "2027-01-05T07:50:00Z",
    "transfers": 0,
    "legs": [
        {
            "mode": "SUBWAY",
            "startTime": "2027-01-05T07:30:00Z",
            "endTime": "2027-01-05T07:50:00Z",
            "duration": 1200,
            "from": {"name": "Liège"},
            "to": {"name": "Saint-Lazare"},
            "routeShortName": "13",
        }
    ],
}


@pytest.fixture(autouse=True)
def _tuesday(monkeypatch) -> None:
    monkeypatch.setattr(
        transitous, "reference_day", lambda _today: transitous.date(2027, 1, 5)
    )


def _zone(client, auth_headers, **params):
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    return client.get(
        "/zone", params={"address": "Paris", "minutes": 45, **params}, headers=auth_headers()
    )


def _housing(client, auth_headers, **params):
    respx.get(GEOCODE_URL).mock(return_value=httpx.Response(200, json=GEOCODE_MATCH))
    return client.get(
        "/housing", params={**HOUSING_PARAMS, **params}, headers=auth_headers()
    )


@respx.mock
def test_transit_zone_follows_the_timetable(client, auth_headers) -> None:
    route = respx.get(ONE_TO_ALL_URL).mock(return_value=httpx.Response(200, json={"all": []}))
    body = _zone(client, auth_headers, mode="transit", arrive_at="10:30").json()
    assert body["estimated"] is False
    [feature] = body["isochrone"]["features"]
    assert feature["type"] == "Feature"
    assert feature["geometry"]["type"] == "Polygon"
    assert "2027-01-05T09:30:00Z" in [c.request.url.params["time"] for c in route.calls]


@respx.mock
def test_transit_zone_arrives_at_nine_by_default(client, auth_headers) -> None:
    route = respx.get(ONE_TO_ALL_URL).mock(return_value=httpx.Response(200, json={"all": []}))
    _zone(client, auth_headers)
    assert "2027-01-05T08:00:00Z" in [c.request.url.params["time"] for c in route.calls]


@respx.mock
@pytest.mark.parametrize("arrive_at", ["9:00", "24:00", "09:60", "09:00:00", "", "demain"])
def test_rejects_an_invalid_arrival_time(client, auth_headers, arrive_at) -> None:
    assert _zone(client, auth_headers, arrive_at=arrive_at).status_code == 400
    assert _housing(client, auth_headers, arrive_at2=arrive_at).status_code == 400


@respx.mock
@pytest.mark.parametrize("mode", ["walk", "drive"])
def test_walking_and_driving_zones_come_from_ign(client, auth_headers, mode) -> None:
    respx.get(ISOCHRONE_URL).mock(return_value=httpx.Response(200, json={"geometry": SQUARE}))
    body = _zone(client, auth_headers, mode=mode).json()
    assert body["isochrone"]["features"][0]["geometry"] == SQUARE
    assert body["estimated"] is False


@respx.mock
@pytest.mark.parametrize("outage", OUTAGES)
@pytest.mark.parametrize(
    ("mode", "url", "estimated"),
    [("transit", ONE_TO_ALL_URL, True), ("walk", ISOCHRONE_URL, False)],
)
def test_geoapify_takes_over_a_zone(client, auth_headers, mode, url, estimated, outage) -> None:
    respx.get(url).mock(**outage)
    fallback = respx.get(ISOLINE_URL).mock(return_value=httpx.Response(200, json=GEOAPIFY_ZONE))
    body = _zone(client, auth_headers, mode=mode).json()
    assert body["isochrone"] == GEOAPIFY_ZONE
    assert body["estimated"] is estimated
    assert fallback.calls.last.request.url.params["mode"] == mode


@respx.mock
def test_geoapify_takes_over_past_the_daily_limit(client, auth_headers, monkeypatch) -> None:
    monkeypatch.setattr(transitous, "_DAILY_LIMIT", transitous.parse_limit("1/day"))
    respx.get(ONE_TO_ALL_URL).mock(return_value=httpx.Response(200, json={"all": []}))
    respx.get(ISOLINE_URL).mock(return_value=httpx.Response(200, json=GEOAPIFY_ZONE))
    assert _zone(client, auth_headers).json()["estimated"] is True


@respx.mock
def test_a_failing_source_is_logged_without_the_address(client, auth_headers, caplog) -> None:
    respx.get(ONE_TO_ALL_URL).mock(return_value=httpx.Response(503))
    respx.get(ISOLINE_URL).mock(return_value=httpx.Response(200, json=GEOAPIFY_ZONE))
    _zone(client, auth_headers)
    [record] = [r for r in caplog.records if r.name == "main"]
    assert "transit" in record.getMessage()
    assert "503" in record.getMessage()
    # Where someone works.
    assert "48.85" not in caplog.text


@respx.mock
def test_housing_describes_the_best_trip_of_each_person(client, auth_headers) -> None:
    plan = respx.get(PLAN_URL).mock(
        return_value=httpx.Response(200, json={"itineraries": [METRO_TRIP]})
    )
    respx.get(ROUTE_URL).mock(return_value=httpx.Response(200, json={"duration": 15}))
    body = _housing(
        client, auth_headers, modes1="transit", modes2="transit,drive", arrive_at2="10:00"
    ).json()
    assert body["time_to_work1_minutes"] == 20
    assert body["trip_to_work1"]["mode"] == "transit"
    assert body["trip_to_work1"]["legs"][0]["line"] == "13"
    assert body["time_to_work2_minutes"] == 15
    assert body["trip_to_work2"] == {"mode": "drive", "legs": []}
    times = {(c.request.url.params["toPlace"], c.request.url.params["time"]) for c in plan.calls}
    assert times == {
        ("48.85,2.35", "2027-01-05T08:00:00Z"),
        ("48.86,2.36", "2027-01-05T09:00:00Z"),
    }


@respx.mock
def test_housing_by_bicycle_comes_from_geoapify(client, auth_headers) -> None:
    respx.get(ROUTING_URL).mock(
        return_value=httpx.Response(200, json={"features": [{"properties": {"time": 600}}]})
    )
    body = _housing(client, auth_headers, modes1="bicycle", modes2="bicycle").json()
    assert body["time_to_work1_minutes"] == 10
    assert body["trip_to_work1"] == {"mode": "bicycle", "legs": []}


@respx.mock
@pytest.mark.parametrize("outage", OUTAGES)
def test_housing_keeps_a_duration_without_the_timetable(client, auth_headers, outage) -> None:
    respx.get(PLAN_URL).mock(**outage)
    respx.get(ROUTING_URL).mock(
        return_value=httpx.Response(200, json={"features": [{"properties": {"time": 1800}}]})
    )
    body = _housing(client, auth_headers, modes1="transit", modes2="transit").json()
    assert body["time_to_work1_minutes"] == 30
    # Which lines to take is not known.
    assert body["trip_to_work1"] is None


@respx.mock
def test_housing_by_car_is_the_same_trip_whoever_answers(client, auth_headers) -> None:
    respx.get(ROUTE_URL).mock(return_value=httpx.Response(500))
    respx.get(ROUTING_URL).mock(
        return_value=httpx.Response(200, json={"features": [{"properties": {"time": 1800}}]})
    )
    body = _housing(client, auth_headers, modes1="drive", modes2="drive").json()
    assert body["trip_to_work1"] == {"mode": "drive", "legs": []}
