// Walking and driving times from the French mapping agency. No key needed.
import { jsonOf, type Path, type Point, request, UpstreamError } from "./http.ts";

const API_URL = "https://data.geopf.fr/navigation";
// The only two it has.
const PROFILES = { walk: "pedestrian", drive: "car" };
const COMMON = { resource: "bdtopo-valhalla", timeUnit: "minute" };
const TIMEOUT = 15;
const PATH_PRECISION = 5;

export type IgnMode = keyof typeof PROFILES;

// GeoJSON geometry of the places from which the point can be reached.
export async function fetchZone([lat, lon]: Point, minutes: number, mode: IgnMode) {
  const params = {
    ...COMMON,
    point: `${lon},${lat}`,
    profile: PROFILES[mode],
    costType: "time",
    costValue: minutes,
    direction: "arrival",
    geometryFormat: "geojson",
  };
  const { geometry } = await jsonOf(
    await request(`${API_URL}/isochrone`, { params, timeout: TIMEOUT }),
  );
  if (!geometry) throw new UpstreamError("Unexpected answer");
  return geometry;
}

// Null when there is no route between the two points.
export async function fetchRoute(
  [homeLat, homeLon]: Point,
  [workLat, workLon]: Point,
  mode: IgnMode,
): Promise<{ seconds: number; path: Path | null } | null> {
  const params = {
    ...COMMON,
    start: `${homeLon},${homeLat}`,
    end: `${workLon},${workLat}`,
    profile: PROFILES[mode],
    optimization: "fastest",
    getSteps: false,
    geometryFormat: "polyline",
  };
  const response = await request(`${API_URL}/itineraire`, { params, timeout: TIMEOUT });
  if (response.status === 404 && (await response.clone().text()).includes("No path found")) {
    await response.body?.cancel();
    return null;
  }
  const { duration, geometry } = await jsonOf(response);
  if (typeof duration !== "number") throw new UpstreamError("Unexpected answer");
  const path = typeof geometry === "string"
    ? { points: geometry, precision: PATH_PRECISION }
    : null;
  return { seconds: duration * 60, path };
}
