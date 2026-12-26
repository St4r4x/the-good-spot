"""Public transport times from Transitous, computed from official timetables.

Their terms (https://transitous.org/api/): open source and non-commercial projects
only, requests that say who calls and how to reach them, a visible link to their
sources, and an agreement above 720 requests a day.
"""

import asyncio
import math
import re
from collections import OrderedDict
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import httpx
import shapely
from limits import parse as parse_limit
from limits.storage import MemoryStorage
from limits.strategies import MovingWindowRateLimiter

_API_URL = "https://api.transitous.org/api/v1"
ONE_TO_ALL_URL = f"{_API_URL}/one-to-all"
PLAN_URL = f"{_API_URL}/plan"
_HEADERS = {"User-Agent": "the-good-spot/1.11.0 (+https://github.com/St4r4x/the-good-spot)"}
_TIMEOUT = 15
_PARIS = ZoneInfo("Europe/Paris")

# All users together, a little below their threshold.
_DAILY_LIMIT = parse_limit("700/day")
_limiter = MovingWindowRateLimiter(MemoryStorage())

# The time to a stop includes the wait between the arrival and the requested time.
# Asking for a second, earlier time removes most of it where services are rare.
_ARRIVALS_MINUTES_EARLIER = (0, 10)

# In metres per minute as the crow flies. Streets make the real walk longer: this
# gives zones within 2 to 3 minutes of the detailed trips, on average.
_WALKING_SPEED = 60
# Longest walk between a stop and a door in the detailed trips.
_MAX_WALK_MINUTES = 15
_MAX_WALK_ONLY_MINUTES = 30

# (month, day). Christmas week has a reduced timetable. Public holidays that move
# every year never fall on a Tuesday.
_HOLIDAYS = {(5, 1), (5, 8), (7, 14), (8, 15), (11, 1), (11, 11), (1, 1)} | {
    (12, day) for day in range(24, 32)
}

_KINDS = {
    "SUBWAY": "metro",
    "TRAM": "tram",
    "BUS": "bus",
    "COACH": "coach",
    "FERRY": "ferry",
    "CABLE_CAR": "cable",
    "AERIAL_LIFT": "cable",
    "FUNICULAR": "cable",
    **dict.fromkeys(
        ("RAIL", "REGIONAL_RAIL", "REGIONAL_FAST_RAIL", "SUBURBAN", "METRO"), "train"
    ),
    **dict.fromkeys(("LONG_DISTANCE", "HIGHSPEED_RAIL", "NIGHT_RAIL"), "train"),
}
_RER_LINES = set("ABCDE")

_zones: OrderedDict[tuple, dict] = OrderedDict()
_MAX_ZONES = 200


class DailyLimitReached(Exception):
    pass


def reset() -> None:
    """Forgets the zones and the requests of the day. For tests."""
    _zones.clear()
    _limiter.storage.reset()


def reference_day(today: date) -> date:
    """The next ordinary Tuesday: timetables only cover the coming weeks."""
    day = today + timedelta(days=(1 - today.weekday()) % 7 or 7)
    while (day.month, day.day) in _HOLIDAYS:
        day += timedelta(days=7)
    return day


def arrival_instant(arrive_at: str, day: date, minutes_earlier: int = 0) -> str:
    local = datetime.combine(day, time.fromisoformat(arrive_at), tzinfo=_PARIS)
    instant = local.astimezone(UTC) - timedelta(minutes=minutes_earlier)
    return instant.strftime("%Y-%m-%dT%H:%M:%SZ")


def _today() -> date:
    return datetime.now(_PARIS).date()


async def _get(client: httpx.AsyncClient, url: str, params: dict) -> dict:
    if not _limiter.hit(_DAILY_LIMIT, "transitous"):
        raise DailyLimitReached
    resp = await client.get(url, params=params, headers=_HEADERS, timeout=_TIMEOUT)
    resp.raise_for_status()
    return resp.json()


def build_zone(stops: list[dict], lat: float, lon: float, minutes: int) -> dict:
    """GeoJSON geometry of what is within reach on foot around each stop."""
    # Metres per degree, near enough at this scale.
    scale = (111_320 * math.cos(math.radians(lat)), 110_540)
    x, y = lon * scale[0], lat * scale[1]
    circles = {(None, None): (min(minutes, _MAX_WALK_ONLY_MINUTES) * _WALKING_SPEED, x, y)}
    for stop in stops:
        left = min(minutes - stop["duration"], _MAX_WALK_MINUTES)
        if left <= 0:
            continue
        x, y = stop["place"]["lon"] * scale[0], stop["place"]["lat"] * scale[1]
        # Platforms of a same station: only the best of each 60 m square is kept.
        square = (round(x / 60), round(y / 60))
        radius = left * _WALKING_SPEED
        if square not in circles or radius > circles[square][0]:
            circles[square] = (radius, x, y)
    radii, xs, ys = zip(*circles.values())
    zone = shapely.union_all(shapely.buffer(shapely.points(xs, ys), radii, quad_segs=5))
    # Fills the slits between circles, and drops details too small to be seen.
    zone = zone.buffer(80, quad_segs=2).buffer(-80, quad_segs=2).simplify(20)
    degrees = shapely.transform(zone, lambda points: (points / scale).round(5))
    return shapely.geometry.mapping(degrees)


async def fetch_zone(
    client: httpx.AsyncClient,
    lat: float,
    lon: float,
    minutes: int,
    arrive_at: str,
    day: date | None = None,
) -> dict:
    """GeoJSON geometry of the places from which the point is reached in time."""
    day = day or reference_day(_today())
    key = (lat, lon, minutes, arrive_at, day)
    if key in _zones:
        _zones.move_to_end(key)
        return _zones[key]
    answers = await asyncio.gather(
        *(
            _get(
                client,
                ONE_TO_ALL_URL,
                {
                    "one": f"{lat},{lon}",
                    "time": arrival_instant(arrive_at, day, earlier),
                    "arriveBy": "true",
                    "maxTravelTime": minutes,
                },
            )
            for earlier in _ARRIVALS_MINUTES_EARLIER
        )
    )
    stops = [stop for answer in answers for stop in answer["all"]]
    # Up to half a second of computing, which would block every other request.
    zone = await asyncio.to_thread(build_zone, stops, lat, lon, minutes)
    _zones[key] = zone
    if len(_zones) > _MAX_ZONES:
        _zones.popitem(last=False)
    return zone


def _instant(value: str) -> datetime:
    return datetime.fromisoformat(value)


def _paris_time(value: str) -> str:
    return _instant(value).astimezone(_PARIS).strftime("%H:%M")


def _kind(leg: dict) -> str:
    kind = _KINDS.get(leg["mode"], "other")
    return "rer" if kind == "train" and leg.get("routeShortName") in _RER_LINES else kind


def _direction(leg: dict) -> str | None:
    headsign = leg.get("headsign")
    # Trains show a mission code, such as VONY, instead of where they go.
    if not headsign or re.fullmatch("[A-Z]{4}", headsign):
        return leg.get("tripTo", {}).get("name") or headsign or None
    return headsign


def _legs(itinerary: dict) -> list[dict]:
    legs = []
    previous_end = itinerary["startTime"]
    for leg in itinerary["legs"]:
        minutes = round(leg["duration"] / 60)
        if leg["mode"] == "WALK":
            name = leg["to"]["name"]
            if minutes:
                legs.append(
                    {"kind": "walk", "minutes": minutes, "to": None if name == "END" else name}
                )
        else:
            wait = _instant(leg["startTime"]) - _instant(previous_end)
            legs.append(
                {
                    "kind": _kind(leg),
                    "line": leg.get("routeShortName") or None,
                    "color": leg.get("routeColor") or None,
                    "text_color": leg.get("routeTextColor") or None,
                    "direction": _direction(leg),
                    "from": leg["from"]["name"],
                    "to": leg["to"]["name"],
                    "minutes": minutes,
                    "wait_minutes": round(wait.total_seconds() / 60),
                }
            )
        previous_end = leg["endTime"]
    return legs


async def fetch_trip(
    client: httpx.AsyncClient,
    home: tuple[float, float],
    work: tuple[float, float],
    arrive_at: str,
    day: date | None = None,
) -> tuple[float, dict] | None:
    """Duration in seconds and steps of the best trip. None without any route."""
    arrival = arrival_instant(arrive_at, day or reference_day(_today()))
    answer = await _get(
        client,
        PLAN_URL,
        {
            "fromPlace": f"{home[0]},{home[1]}",
            "toPlace": f"{work[0]},{work[1]}",
            "time": arrival,
            "arriveBy": "true",
            "numItineraries": 5,
        },
    )
    walks = answer.get("direct") or []
    earliest = _instant(arrival) - timedelta(hours=1)
    rides = answer["itineraries"]
    rides = [ride for ride in rides if _instant(ride["endTime"]) >= earliest] or rides
    # Walks first: they win when they are as fast.
    best = min(
        [*walks, *rides], key=lambda trip: (trip["duration"], trip["transfers"]), default=None
    )
    if best is None:
        return None
    if all(leg["mode"] == "WALK" for leg in best["legs"]):
        return best["duration"], {"mode": "walk", "legs": []}
    return best["duration"], {
        "mode": "transit",
        "departure": _paris_time(best["startTime"]),
        "arrival": _paris_time(best["endTime"]),
        "transfers": best["transfers"],
        "legs": _legs(best),
    }
