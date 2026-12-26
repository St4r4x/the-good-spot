"""Walking and driving times from the French mapping agency. No key needed."""

import httpx

_API_URL = "https://data.geopf.fr/navigation"
ISOCHRONE_URL = f"{_API_URL}/isochrone"
ROUTE_URL = f"{_API_URL}/itineraire"
# The only two it has.
PROFILES = {"walk": "pedestrian", "drive": "car"}
_RESOURCE = "bdtopo-valhalla"
_TIMEOUT = 15


async def fetch_zone(
    client: httpx.AsyncClient, lat: float, lon: float, minutes: int, mode: str
) -> dict:
    """GeoJSON geometry of the places from which the point can be reached."""
    resp = await client.get(
        ISOCHRONE_URL,
        params={
            "point": f"{lon},{lat}",
            "resource": _RESOURCE,
            "profile": PROFILES[mode],
            "costType": "time",
            "costValue": minutes,
            "timeUnit": "minute",
            "direction": "arrival",
            "geometryFormat": "geojson",
        },
        timeout=_TIMEOUT,
    )
    resp.raise_for_status()
    return resp.json()["geometry"]


async def fetch_seconds(
    client: httpx.AsyncClient,
    home: tuple[float, float],
    work: tuple[float, float],
    mode: str,
) -> float | None:
    """None when there is no route between the two points."""
    resp = await client.get(
        ROUTE_URL,
        params={
            "start": f"{home[1]},{home[0]}",
            "end": f"{work[1]},{work[0]}",
            "resource": _RESOURCE,
            "profile": PROFILES[mode],
            "optimization": "fastest",
            "timeUnit": "minute",
            "getSteps": "false",
        },
        timeout=_TIMEOUT,
    )
    if resp.status_code == 404 and "No path found" in resp.text:
        return None
    resp.raise_for_status()
    return resp.json()["duration"] * 60
