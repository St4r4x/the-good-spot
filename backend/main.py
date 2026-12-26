import asyncio
import logging
import os
import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from limits import parse as parse_rate_limit
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.wrappers import Limit

import ign
import transitous
from overpass import fetch_overpass_pois
from poi_cache import CacheKey, create_pool, get_cached_pois, upsert_pois
from poi_dedup import dedupe_pois
from poi_tiles import bbox_to_tiles, tile_for_point, tiles_bbox

load_dotenv()

_logger = logging.getLogger(__name__)

GEOAPIFY_API_KEY = os.environ["GEOAPIFY_API_KEY"]
GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search"
ISOLINE_URL = "https://api.geoapify.com/v1/isoline"
ROUTING_URL = "https://api.geoapify.com/v1/routing"
PLACES_URL = "https://api.geoapify.com/v2/places"
MAX_MINUTES = 60
TRAVEL_MODES = {"transit", "walk", "bicycle", "drive"}
DEFAULT_ARRIVAL = "09:00"

SUPABASE_URL = os.environ.get("SUPABASE_URL")
RATE_LIMIT = "200/day"

DATABASE_URL = os.environ.get("DATABASE_URL")
_db_pool = None

_jwk_client = (
    jwt.PyJWKClient(f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json")
    if SUPABASE_URL
    else None
)

POI_GROUPS: dict[str, list[str]] = {
    "education": [
        "education.school",
        "childcare.kindergarten",
        "education.music_school",
    ],
    "sport": [
        "sport.fitness",
        "sport.pitch",
        "sport.sports_centre",
        "sport.horse_riding",
        "activity.sport_club",
    ],
    "commerce": [
        "commercial.supermarket",
        "commercial.convenience",
        "commercial.food_and_drink",
        "commercial.marketplace",
    ],
    "health": [
        "healthcare.hospital",
        "healthcare.clinic_or_praxis",
        "healthcare.pharmacy",
    ],
    "parks": ["leisure.park", "leisure.playground"],
    "catering": ["catering.restaurant", "catering.cafe", "catering.bar"],
    "public_transport": ["public_transport"],
    "culture": [
        "entertainment.culture",
        "entertainment.museum",
        "entertainment.cinema",
        "tourism.sights",
    ],
}


def get_current_user_id(request: Request) -> str | None:
    auth_header = request.headers.get("authorization")
    if not auth_header or not auth_header.startswith("Bearer ") or not _jwk_client:
        return None
    token = auth_header.removeprefix("Bearer ")
    try:
        signing_key = _jwk_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token, signing_key.key, algorithms=["ES256"], audience="authenticated"
        )
    except jwt.PyJWTError:
        return None
    return payload.get("sub")


def require_user_id(request: Request) -> str:
    user_id = get_current_user_id(request)
    if user_id is None:
        raise HTTPException(401, "Authentification requise.")
    return user_id


def rate_limit_key(request: Request) -> str:
    # require_user_id (dépendance FastAPI déclarée sur chaque endpoint) a déjà
    # rejeté avec 401 toute requête sans JWT valide avant que ce code ne
    # s'exécute — user_id est donc toujours présent ici.
    return f"user:{get_current_user_id(request)}"


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    global _db_pool
    _db_pool = await create_pool(DATABASE_URL)
    yield


limiter = Limiter(key_func=rate_limit_key)
app = FastAPI(lifespan=_lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


def _upstream_reason(resp: httpx.Response) -> str:
    """Start of an upstream error body, safe to log."""
    return resp.text.replace(GEOAPIFY_API_KEY, "***")[:300]


@app.exception_handler(httpx.HTTPError)
async def _upstream_error_handler(request: Request, exc: httpx.HTTPError) -> JSONResponse:
    # Never log the exception itself or its traceback: httpx puts the full
    # request URL in the message, and that URL carries GEOAPIFY_API_KEY.
    status = None
    reason = ""
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        reason = _upstream_reason(exc.response)
    _logger.error(
        "Upstream call failed on %s: %s status=%s %s",
        request.url.path,
        type(exc).__name__,
        status,
        reason,
    )
    if status == 429:
        return JSONResponse(
            # Geoapify uses 429 both for its per-second limit and its daily
            # credit quota, so the message covers the two cases.
            {
                "detail": "Trop de calculs en ce moment. Réessayez dans une minute, "
                "ou demain si le message revient."
            },
            status_code=503,
        )
    return JSONResponse(
        {"detail": "Le service de cartographie ne répond pas. Réessayez dans quelques minutes."},
        status_code=502,
    )


# Mirrors the Limit slowapi builds internally for
# @limiter.shared_limit(RATE_LIMIT, scope="geoapify") (used on /zone and
# /housing below) so a manual hit() in /pois can raise the identical
# RateLimitExceeded — same {"error": ...} body and X-RateLimit-* headers —
# instead of a bare HTTPException with a different shape.
_geoapify_limit = Limit(
    parse_rate_limit(RATE_LIMIT),
    rate_limit_key,
    "geoapify",
    False,
    None,
    None,
    None,
    1,
    True,
)


async def geocode(client: httpx.AsyncClient, address: str) -> dict:
    resp = await client.get(
        GEOCODE_URL, params={"text": address, "apiKey": GEOAPIFY_API_KEY}
    )
    resp.raise_for_status()
    features = resp.json()["features"]
    if not features:
        raise HTTPException(404, f"Adresse introuvable : {address}")
    return features[0]


# An outage, or an answer that is not what was expected.
_SOURCE_ERRORS = (httpx.HTTPError, transitous.DailyLimitReached, ValueError, KeyError)


def _log_fallback(mode: str, exc: Exception) -> None:
    # Not the exception itself: its message can hold the address of a workplace.
    status = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
    _logger.warning(
        "Geoapify takes over for %s: %s status=%s", mode, type(exc).__name__, status
    )


async def _geoapify_zone(
    client: httpx.AsyncClient, lat: float, lon: float, minutes: int, mode: str
) -> dict:
    resp = await client.get(
        ISOLINE_URL,
        params={
            "lat": lat,
            "lon": lon,
            "type": "time",
            "mode": mode,
            "range": minutes * 60,
            "apiKey": GEOAPIFY_API_KEY,
        },
    )
    resp.raise_for_status()
    return resp.json()


async def travel_zone(
    client: httpx.AsyncClient, lat: float, lon: float, minutes: int, mode: str, arrive_at: str
) -> tuple[dict, bool]:
    """The zone, and whether it had to be estimated without the timetable."""
    if mode == "bicycle":
        return await _geoapify_zone(client, lat, lon, minutes, mode), False
    try:
        if mode == "transit":
            geometry = await transitous.fetch_zone(client, lat, lon, minutes, arrive_at)
        else:
            geometry = await ign.fetch_zone(client, lat, lon, minutes, mode)
    except _SOURCE_ERRORS as exc:
        _log_fallback(mode, exc)
        return await _geoapify_zone(client, lat, lon, minutes, mode), mode == "transit"
    feature = {"type": "Feature", "properties": {}, "geometry": geometry}
    return {"type": "FeatureCollection", "features": [feature]}, False


async def _geoapify_seconds(
    client: httpx.AsyncClient,
    home: tuple[float, float],
    work: tuple[float, float],
    mode: str,
) -> float | None:
    """None when this mode has no route between the two points."""
    resp = await client.get(
        ROUTING_URL,
        params={
            "waypoints": f"{home[0]},{home[1]}|{work[0]},{work[1]}",
            "mode": mode,
            "apiKey": GEOAPIFY_API_KEY,
        },
    )
    # The mode is already validated, so a 400 is about the trip itself (e.g. too
    # long to walk). Outages and quota errors have other codes and still raise.
    if resp.status_code == 400:
        _logger.warning("No %s route: %s", mode, _upstream_reason(resp))
        return None
    resp.raise_for_status()
    features = resp.json()["features"]
    return features[0]["properties"]["time"] if features else None


async def travel(
    client: httpx.AsyncClient,
    home: tuple[float, float],
    work: tuple[float, float],
    mode: str,
    arrive_at: str,
) -> tuple[float, dict | None] | None:
    """Seconds and steps of the trip. The steps are None when only its duration is
    known, the whole when this mode has no route."""
    if mode == "bicycle":
        seconds = await _geoapify_seconds(client, home, work, mode)
    else:
        try:
            if mode == "transit":
                return await transitous.fetch_trip(client, home, work, arrive_at)
            seconds = await ign.fetch_seconds(client, home, work, mode)
        except _SOURCE_ERRORS as exc:
            _log_fallback(mode, exc)
            seconds = await _geoapify_seconds(client, home, work, mode)
    if seconds is None:
        return None
    return seconds, None if mode == "transit" else {"mode": mode, "legs": []}


async def best_travel(
    client: httpx.AsyncClient,
    home: tuple[float, float],
    work: tuple[float, float],
    modes: list[str],
    arrive_at: str,
    work_label: str,
) -> tuple[int, dict | None]:
    trips = await asyncio.gather(
        *(travel(client, home, work, mode, arrive_at) for mode in modes)
    )
    possible = [trip for trip in trips if trip is not None]
    if not possible:
        raise HTTPException(
            404,
            f"Aucun itinéraire trouvé vers le {work_label} avec les moyens de "
            "transport choisis.",
        )
    seconds, steps = min(possible, key=lambda trip: trip[0])
    return round(seconds / 60), steps


def validate_mode(mode: str) -> None:
    if mode not in TRAVEL_MODES:
        raise HTTPException(400, f"mode doit être l'un de {sorted(TRAVEL_MODES)}")


def validate_arrival(arrive_at: str) -> None:
    if not re.fullmatch(r"([01][0-9]|2[0-3]):[0-5][0-9]", arrive_at):
        raise HTTPException(400, "L'heure d'arrivée doit être au format HH:MM")


def parse_modes(modes: str) -> list[str]:
    unique = list(dict.fromkeys(modes.split(",")))
    for mode in unique:
        validate_mode(mode)
    return unique


def validate_groups(groups: list[str]) -> None:
    unknown = set(groups) - POI_GROUPS.keys()
    if unknown:
        raise HTTPException(400, f"groups inconnu(s) : {sorted(unknown)}")


def parse_bbox(bbox: str) -> str:
    parts = bbox.split(",")
    if len(parts) != 4:
        raise HTTPException(400, "bbox doit contenir 4 valeurs : lon1,lat1,lon2,lat2")
    try:
        [float(p) for p in parts]
    except ValueError as exc:
        raise HTTPException(400, "bbox doit contenir des nombres") from exc
    return bbox


def group_for_categories(categories: list[str], groups: list[str]) -> str | None:
    # Iterate POI_GROUPS' canonical (insertion) order, not the client-supplied
    # `groups` order, so a category overlapping two groups always resolves the
    # same way regardless of how the frontend ordered its query param.
    for group in POI_GROUPS:
        if group in groups and any(cat in categories for cat in POI_GROUPS[group]):
            return group
    return None


def _geoapify_feature_to_poi(feature: dict, group_list: list[str]) -> dict | None:
    props = feature["properties"]
    group = group_for_categories(props.get("categories", []), group_list)
    if group is None:
        return None
    lon, lat = feature["geometry"]["coordinates"]
    raw = props.get("datasource", {}).get("raw", {})
    return {
        "lat": lat,
        "lon": lon,
        "name": props.get("name"),
        "group": group,
        "source": "geoapify",
        "osm_id": raw.get("osm_id"),
        "osm_type": raw.get("osm_type"),
        "sport": raw.get("sport"),
    }


@app.get("/zone")
@limiter.shared_limit(RATE_LIMIT, scope="geoapify")
async def zone(
    request: Request,
    address: str,
    minutes: int,
    mode: str = "transit",
    arrive_at: str = DEFAULT_ARRIVAL,
    _user_id: str = Depends(require_user_id),
) -> dict:
    """`arrive_at` only matters for transit, the only mode with a timetable."""
    if minutes <= 0 or minutes > MAX_MINUTES:
        raise HTTPException(400, f"minutes doit être entre 1 et {MAX_MINUTES}")
    validate_mode(mode)
    validate_arrival(arrive_at)

    async with httpx.AsyncClient(timeout=30) as client:
        match = await geocode(client, address)
        lon, lat = match["geometry"]["coordinates"]
        isochrone, estimated = await travel_zone(client, lat, lon, minutes, mode, arrive_at)
        return {
            "resolved_address": match["properties"]["formatted"],
            "lat": lat,
            "lon": lon,
            "isochrone": isochrone,
            "estimated": estimated,
        }


@app.get("/housing")
@limiter.shared_limit(RATE_LIMIT, scope="geoapify")
async def housing(
    request: Request,
    address: str,
    work1_lat: float,
    work1_lon: float,
    work2_lat: float,
    work2_lon: float,
    mode: str = "transit",
    modes1: str | None = None,
    modes2: str | None = None,
    arrive_at1: str = DEFAULT_ARRIVAL,
    arrive_at2: str = DEFAULT_ARRIVAL,
    _user_id: str = Depends(require_user_id),
) -> dict:
    """`modes1`/`modes2` are comma-separated; `mode` applies when they are absent."""
    modes_to_work1 = parse_modes(mode if modes1 is None else modes1)
    modes_to_work2 = parse_modes(mode if modes2 is None else modes2)
    validate_arrival(arrive_at1)
    validate_arrival(arrive_at2)
    async with httpx.AsyncClient(timeout=30) as client:
        match = await geocode(client, address)
        lon, lat = match["geometry"]["coordinates"]

        (time1, trip1), (time2, trip2) = await asyncio.gather(
            best_travel(
                client, (lat, lon), (work1_lat, work1_lon), modes_to_work1, arrive_at1, "lieu 1"
            ),
            best_travel(
                client, (lat, lon), (work2_lat, work2_lon), modes_to_work2, arrive_at2, "lieu 2"
            ),
        )
        return {
            "resolved_address": match["properties"]["formatted"],
            "lat": lat,
            "lon": lon,
            "time_to_work1_minutes": time1,
            "time_to_work2_minutes": time2,
            "trip_to_work1": trip1,
            "trip_to_work2": trip2,
        }


@app.get("/pois")
async def pois(
    request: Request, bbox: str, groups: str, _user_id: str = Depends(require_user_id)
) -> dict:
    validated_bbox = parse_bbox(bbox)
    group_list = groups.split(",")
    validate_groups(group_list)

    requested_tiles = bbox_to_tiles(validated_bbox)
    cached = await get_cached_pois(_db_pool, requested_tiles, group_list)
    missing = [key for key, pois_ in cached.items() if pois_ is None]

    all_pois: list[dict] = [poi for pois_ in cached.values() if pois_ for poi in pois_]

    partial = False

    if missing:
        fetch_bbox = tiles_bbox([(x, y) for x, y, _ in missing])
        # Only what is missing: Geoapify caps the number of results, whatever
        # the number of categories.
        missing_groups = list(dict.fromkeys(group for _, _, group in missing))
        categories = ",".join(
            cat for group in missing_groups for cat in POI_GROUPS[group]
        )

        async with httpx.AsyncClient(timeout=30) as client:
            geoapify_task = client.get(
                PLACES_URL,
                params={
                    "categories": categories,
                    "filter": f"rect:{fetch_bbox}",
                    "limit": 500,
                    "apiKey": GEOAPIFY_API_KEY,
                },
            )
            overpass_task = fetch_overpass_pois(client, fetch_bbox, missing_groups)
            geoapify_resp, overpass_pois = await asyncio.gather(
                geoapify_task, overpass_task
            )

        geoapify_resp.raise_for_status()
        # limiter.limiter.hit() only increments the counter and reports
        # whether it stayed within budget — unlike the @limiter.shared_limit
        # decorator used on /zone and /housing, nothing here raises on our
        # behalf, so we check the result and raise ourselves, mirroring
        # slowapi's own Limiter.__evaluate_limits (same check-then-raise,
        # same request.state.view_rate_limit bookkeeping for header
        # injection) so a quota trip here looks identical to one on /zone
        # or /housing.
        limit_key = rate_limit_key(request)
        request.state.view_rate_limit = (_geoapify_limit.limit, [limit_key, "geoapify"])
        if not limiter.limiter.hit(_geoapify_limit.limit, limit_key, "geoapify"):
            raise RateLimitExceeded(_geoapify_limit)

        geoapify_pois = [
            poi
            for feature in geoapify_resp.json()["features"]
            if (poi := _geoapify_feature_to_poi(feature, list(POI_GROUPS.keys())))
            is not None
        ]
        # overpass_pois is None when the Overpass fetch itself failed (network
        # error, HTTP error, bad JSON) — as opposed to succeeding and finding
        # nothing ([]). In that case we still answer this request with
        # whatever Geoapify found, but we must not cache the batch: caching a
        # failure as "0 POIs here" for TILE_TTL_DAYS would hide real POIs for
        # 30 days behind one transient Overpass outage.
        partial = overpass_pois is None
        fresh_pois = dedupe_pois(geoapify_pois + (overpass_pois or []))

        fresh_by_key: dict[CacheKey, list[dict]] = {key: [] for key in missing}
        for poi in fresh_pois:
            key = (*tile_for_point(poi["lat"], poi["lon"]), poi["group"])
            if key in fresh_by_key:
                fresh_by_key[key].append(poi)
        if not partial:
            await upsert_pois(_db_pool, fresh_by_key)

        # Only the POIs actually bucketed into a missing key belong in the
        # response here — fresh_pois itself is drawn from fetch_bbox, which
        # is the bounding rectangle of all missing tiles and can therefore
        # re-cover already-cached tiles too (when misses are non-contiguous).
        # Extending with fresh_pois directly would double-count any POI that
        # falls inside one of those already-cached tiles (once from `cached`,
        # once here). fresh_by_key has already filtered to just what was
        # missing, so reuse it instead of recomputing anything.
        all_pois.extend(poi for pois_ in fresh_by_key.values() for poi in pois_)

    bbox_lon1, bbox_lat1, bbox_lon2, bbox_lat2 = (
        float(p) for p in validated_bbox.split(",")
    )
    min_lon, max_lon = sorted((bbox_lon1, bbox_lon2))
    min_lat, max_lat = sorted((bbox_lat1, bbox_lat2))

    results = [
        {
            "lat": poi["lat"],
            "lon": poi["lon"],
            "name": poi["name"],
            "group": poi["group"],
            "sport": poi.get("sport"),
        }
        for poi in all_pois
        if poi["group"] in group_list
        and min_lon <= poi["lon"] <= max_lon
        and min_lat <= poi["lat"] <= max_lat
    ]
    return {"pois": results, "partial": partial}
