import { HttpError, jsonOf, type Params, type Point, request } from "./http.ts";

const API_URL = "https://api.geoapify.com";

export class GeoapifyError extends HttpError {}

function apiKey(): string {
  const key = Deno.env.get("GEOAPIFY_API_KEY");
  if (key) return key;
  console.error("GEOAPIFY_API_KEY is missing: add it to the secrets of the function");
  throw new GeoapifyError(503, "Le service de cartographie n'est pas encore configuré.");
}

async function get(path: string, params: Params): Promise<Response> {
  try {
    return await request(API_URL + path, { params: { ...params, apiKey: apiKey() } });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw failure(path, String(error));
  }
}

// Start of an error, safe to log.
async function reasonOf(response: Response): Promise<string> {
  return (await response.text()).replaceAll(apiKey(), "***").slice(0, 300);
}

function failure(path: string, reason: string, status: number | null = null): GeoapifyError {
  console.error(`Geoapify failed on ${path}: status=${status} ${reason}`);
  // Both its limit per second and its daily quota.
  return status === 429
    ? new GeoapifyError(
      503,
      "Trop de calculs en ce moment. Réessayez dans une minute, ou demain si le message revient.",
    )
    : new GeoapifyError(
      502,
      "Le service de cartographie ne répond pas. Réessayez dans quelques minutes.",
    );
}

// deno-lint-ignore no-explicit-any
async function getJson(path: string, params: Params): Promise<any> {
  const response = await get(path, params);
  if (!response.ok) throw failure(path, await reasonOf(response), response.status);
  try {
    return await jsonOf(response);
  } catch (error) {
    throw failure(path, String(error), response.status);
  }
}

export type Address = { formatted: string; point: Point };

export async function geocode(address: string): Promise<Address> {
  const { features } = await getJson("/v1/geocode/search", { text: address });
  if (!features.length) throw new HttpError(404, `Adresse introuvable : ${address}`);
  const [{ geometry, properties }] = features;
  const [lon, lat] = geometry.coordinates;
  return { formatted: properties.formatted, point: [lat, lon] };
}

export function fetchZone([lat, lon]: Point, minutes: number, mode: string): Promise<object> {
  return getJson("/v1/isoline", { lat, lon, type: "time", mode, range: minutes * 60 });
}

// Null when this mode has no route between the two points.
export async function fetchSeconds(home: Point, work: Point, mode: string): Promise<number | null> {
  const path = "/v1/routing";
  const response = await get(path, { waypoints: `${home}|${work}`, mode });
  // The mode is already checked, so this is about the trip itself, such as one too long
  // to walk. Outages and quotas have other codes.
  if (response.status === 400) {
    console.warn(`No ${mode} route: ${await reasonOf(response)}`);
    return null;
  }
  if (!response.ok) throw failure(path, await reasonOf(response), response.status);
  const { features } = await jsonOf(response);
  return features.length ? features[0].properties.time : null;
}

export const MAX_PLACES = 500;

export async function fetchPlaces(
  categories: string[],
  bbox: number[],
  // deno-lint-ignore no-explicit-any
): Promise<any[]> {
  const params = { categories: categories.join(), filter: `rect:${bbox}`, limit: MAX_PLACES };
  return (await getJson("/v2/places", params)).features;
}
