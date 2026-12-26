from datetime import date

import httpx
import pytest
import respx
from shapely.geometry import Point, shape

import transitous
from transitous import (
    ONE_TO_ALL_URL,
    PLAN_URL,
    DailyLimitReached,
    arrival_instant,
    build_zone,
    fetch_trip,
    fetch_zone,
    reference_day,
)

HOME = (48.8795, 2.3275)
WORK = (48.855, 2.359)
TUESDAY = date(2027, 1, 5)


@pytest.mark.parametrize(
    ("today", "expected"),
    [
        (date(2027, 1, 13), date(2027, 1, 19)),
        # Never today, whose timetable may already be under way.
        (date(2027, 1, 12), date(2027, 1, 19)),
        # Christmas week, then 1 January.
        (date(2026, 12, 26), date(2027, 1, 5)),
        # 14 July 2026 is a Tuesday.
        (date(2026, 7, 10), date(2026, 7, 21)),
    ],
)
def test_reference_day_is_an_ordinary_tuesday(today, expected) -> None:
    assert reference_day(today) == expected


def test_arrival_instant_follows_paris_time_in_winter_and_summer() -> None:
    assert arrival_instant("09:00", date(2027, 1, 5)) == "2027-01-05T08:00:00Z"
    assert arrival_instant("09:00", date(2027, 7, 6)) == "2027-07-06T07:00:00Z"
    assert arrival_instant("00:05", date(2027, 1, 5), minutes_earlier=10) == "2027-01-04T22:55:00Z"


def _stop(lat: float, lon: float, duration: int) -> dict:
    return {"place": {"lat": lat, "lon": lon}, "duration": duration}


def test_build_zone_reaches_what_is_left_to_walk_around_each_stop() -> None:
    # 20 minutes to a stop about 5 km north, so 10 left: 600 m around it.
    zone = shape(build_zone([_stop(48.900, 2.359, 20)], *WORK, 30))
    assert zone.contains(Point(2.359, 48.900 + 0.0050))
    assert not zone.contains(Point(2.359, 48.900 + 0.0060))
    # Around the workplace itself, on foot.
    assert zone.contains(Point(2.359, 48.855 + 0.0150))
    # In between, there is nowhere to get off.
    assert not zone.contains(Point(2.359, 48.882))


def test_build_zone_never_walks_more_than_15_minutes_from_a_stop() -> None:
    zone = shape(build_zone([_stop(48.950, 2.359, 5)], *WORK, 60))
    assert zone.contains(Point(2.359, 48.950 + 0.0078))
    assert not zone.contains(Point(2.359, 48.950 + 0.0086))


def test_build_zone_without_any_stop_is_the_walk_from_the_workplace() -> None:
    zone = shape(build_zone([], *WORK, 10))
    assert zone.geom_type == "Polygon"
    assert zone.contains(Point(2.359, 48.855 + 0.0050))
    assert not zone.contains(Point(2.359, 48.855 + 0.0060))


def _zone_route(*answers: list[dict]) -> respx.Route:
    return respx.get(ONE_TO_ALL_URL).mock(
        side_effect=[httpx.Response(200, json={"all": stops}) for stops in answers]
    )


@respx.mock
async def test_fetch_zone_keeps_the_best_of_two_arrival_times() -> None:
    route = _zone_route([_stop(48.900, 2.359, 29)], [_stop(48.900, 2.359, 20)])
    async with httpx.AsyncClient() as client:
        zone = shape(await fetch_zone(client, *WORK, 30, "09:00", TUESDAY))
    assert zone.contains(Point(2.359, 48.900 + 0.0050))
    asked = [call.request.url.params for call in route.calls]
    assert sorted(p["time"] for p in asked) == ["2027-01-05T07:50:00Z", "2027-01-05T08:00:00Z"]
    assert {(p["one"], p["maxTravelTime"], p["arriveBy"]) for p in asked} == {
        ("48.855,2.359", "30", "true")
    }
    # Their terms: say who calls and how to reach them.
    assert "github.com/St4r4x/the-good-spot" in route.calls[0].request.headers["user-agent"]


@respx.mock
async def test_fetch_zone_asks_only_once_for_the_same_zone() -> None:
    route = respx.get(ONE_TO_ALL_URL).mock(return_value=httpx.Response(200, json={"all": []}))
    async with httpx.AsyncClient() as client:
        first = await fetch_zone(client, *WORK, 30, "09:00", TUESDAY)
        assert await fetch_zone(client, *WORK, 30, "09:00", TUESDAY) == first
        assert route.call_count == 2
        await fetch_zone(client, *WORK, 30, "10:00", TUESDAY)
        await fetch_zone(client, *WORK, 45, "09:00", TUESDAY)
    assert route.call_count == 6


@respx.mock
async def test_daily_limit_stops_calling(monkeypatch) -> None:
    monkeypatch.setattr(transitous, "_DAILY_LIMIT", transitous.parse_limit("2/day"))
    route = respx.get(ONE_TO_ALL_URL).mock(return_value=httpx.Response(200, json={"all": []}))
    async with httpx.AsyncClient() as client:
        await fetch_zone(client, *WORK, 30, "09:00", TUESDAY)
        with pytest.raises(DailyLimitReached):
            await fetch_zone(client, *WORK, 45, "09:00", TUESDAY)
    assert route.call_count == 2


def _walk(start: str, end: str, seconds: int, to: str = "END") -> dict:
    return {
        "mode": "WALK",
        "startTime": f"2027-01-05T{start}:00Z",
        "endTime": f"2027-01-05T{end}:00Z",
        "duration": seconds,
        "from": {"name": "START"},
        "to": {"name": to},
    }


def _ride(start: str, end: str, seconds: int, **leg: object) -> dict:
    return {
        "mode": "SUBWAY",
        "startTime": f"2027-01-05T{start}:00Z",
        "endTime": f"2027-01-05T{end}:00Z",
        "duration": seconds,
        "from": {"name": "Liège"},
        "to": {"name": "Champs-Élysées - Clemenceau"},
        "tripTo": {"name": "Châtillon - Montrouge"},
        "headsign": "Châtillon - Montrouge",
        "routeShortName": "13",
        "routeColor": "6ec4e8",
        "routeTextColor": "000000",
        **leg,
    }


def _itinerary(minutes: int, legs: list[dict], transfers: int = 0) -> dict:
    return {
        "duration": minutes * 60,
        "startTime": legs[0]["startTime"],
        "endTime": legs[-1]["endTime"],
        "transfers": transfers,
        "legs": legs,
    }


def _mock_plan(itineraries: list[dict], direct: list[dict] | None = None) -> respx.Route:
    return respx.get(PLAN_URL).mock(
        return_value=httpx.Response(200, json={"itineraries": itineraries, "direct": direct or []})
    )


async def _trip() -> tuple[float, dict] | None:
    async with httpx.AsyncClient() as client:
        return await fetch_trip(client, HOME, WORK, "09:00", TUESDAY)


@respx.mock
async def test_fetch_trip_describes_each_step_in_paris_time() -> None:
    route = _mock_plan(
        [
            _itinerary(
                21,
                [
                    _walk("07:31", "07:33", 120, to="Liège"),
                    _ride("07:33", "07:38", 300),
                    _walk("07:38", "07:41", 180, to="Champs-Élysées - Clemenceau"),
                    _ride("07:43", "07:49", 360, routeShortName="1", mode="SUBWAY"),
                    _walk("07:49", "07:52", 180),
                ],
                transfers=1,
            )
        ]
    )
    assert await _trip() == (
        1260,
        {
            "mode": "transit",
            "departure": "08:31",
            "arrival": "08:52",
            "transfers": 1,
            "legs": [
                {"kind": "walk", "minutes": 2, "to": "Liège"},
                {
                    "kind": "metro",
                    "line": "13",
                    "color": "6ec4e8",
                    "text_color": "000000",
                    "direction": "Châtillon - Montrouge",
                    "from": "Liège",
                    "to": "Champs-Élysées - Clemenceau",
                    "minutes": 5,
                    "wait_minutes": 0,
                },
                {"kind": "walk", "minutes": 3, "to": "Champs-Élysées - Clemenceau"},
                {
                    "kind": "metro",
                    "line": "1",
                    "color": "6ec4e8",
                    "text_color": "000000",
                    "direction": "Châtillon - Montrouge",
                    "from": "Liège",
                    "to": "Champs-Élysées - Clemenceau",
                    "minutes": 6,
                    "wait_minutes": 2,
                },
                {"kind": "walk", "minutes": 3, "to": None},
            ],
        },
    )
    params = route.calls.last.request.url.params
    assert params["fromPlace"] == "48.8795,2.3275"
    assert params["toPlace"] == "48.855,2.359"
    assert params["time"] == "2027-01-05T08:00:00Z"
    assert params["arriveBy"] == "true"


@respx.mock
@pytest.mark.parametrize(
    ("leg", "kind"),
    [
        ({"mode": "REGIONAL_RAIL", "routeShortName": "A"}, "rer"),
        ({"mode": "REGIONAL_RAIL", "routeShortName": "L"}, "train"),
        ({"mode": "TRAM", "routeShortName": "T3a"}, "tram"),
        ({"mode": "BUS", "routeShortName": "92"}, "bus"),
        ({"mode": "AERIAL_LIFT", "routeShortName": "C1"}, "cable"),
        ({"mode": "SOMETHING_NEW", "routeShortName": "9"}, "other"),
    ],
)
async def test_fetch_trip_names_the_kind_of_line(leg, kind) -> None:
    _mock_plan([_itinerary(5, [_ride("07:33", "07:38", 300, **leg)])])
    result = await _trip()
    assert result[1]["legs"][0]["kind"] == kind


@respx.mock
async def test_fetch_trip_gives_the_terminus_instead_of_a_mission_code() -> None:
    _mock_plan(
        [
            _itinerary(
                5,
                [
                    _ride(
                        "07:33",
                        "07:38",
                        300,
                        mode="REGIONAL_RAIL",
                        headsign="VONY",
                        tripTo={"name": "Tournan"},
                    )
                ],
            )
        ]
    )
    result = await _trip()
    assert result[1]["legs"][0]["direction"] == "Tournan"


@respx.mock
async def test_fetch_trip_leaves_out_what_is_missing_or_takes_no_time() -> None:
    ride = _ride("07:33", "07:38", 300)
    for key in ("routeColor", "routeTextColor", "headsign", "tripTo", "routeShortName"):
        del ride[key]
    _mock_plan([_itinerary(5, [_walk("07:33", "07:33", 0, to="Liège"), ride])])
    result = await _trip()
    assert len(result[1]["legs"]) == 1
    assert result[1]["legs"][0]["line"] is None
    assert result[1]["legs"][0]["color"] is None
    assert result[1]["legs"][0]["direction"] is None


@respx.mock
async def test_fetch_trip_prefers_the_shortest_then_the_simplest() -> None:
    def option(line: str, minutes: int, transfers: int) -> dict:
        return _itinerary(
            minutes, [_ride("07:20", "07:50", 1800, routeShortName=line)], transfers
        )

    _mock_plan([option("slow", 30, 0), option("changes", 25, 2), option("simple", 25, 1)])
    result = await _trip()
    assert result[0] == 1500
    assert result[1]["legs"][0]["line"] == "simple"


@respx.mock
async def test_fetch_trip_ignores_a_trip_that_arrives_long_before() -> None:
    early = _itinerary(10, [_ride("05:00", "05:10", 600, routeShortName="night")])
    usual = _itinerary(30, [_ride("07:20", "07:50", 1800, routeShortName="day")])
    _mock_plan([early, usual])
    assert (await _trip())[1]["legs"][0]["line"] == "day"
    # Better than nothing where few services run.
    _mock_plan([early])
    assert (await _trip())[1]["legs"][0]["line"] == "night"


@respx.mock
async def test_fetch_trip_walks_when_it_is_as_fast() -> None:
    walk = _itinerary(8, [_walk("07:52", "08:00", 480)])
    _mock_plan([_itinerary(8, [_ride("07:40", "07:48", 480)])], direct=[walk])
    assert await _trip() == (480, {"mode": "walk", "legs": []})


@respx.mock
async def test_fetch_trip_is_none_without_any_route() -> None:
    _mock_plan([])
    assert await _trip() is None
