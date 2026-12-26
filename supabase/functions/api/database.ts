// The two tables only this function can reach (migrations 0005 and 0007).
import { HttpError, jsonOf, request, UpstreamError } from "./http.ts";
import type { Place } from "./pois.ts";
import type { PoiGroup } from "./groups.ts";
import type { Tile, Tiles } from "./tiles.ts";

const DAILY_LIMIT = 200;

function apiHeaders(): Record<string, string> {
  const { default: secret } = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  if (secret) return { apikey: secret };
  // Projects that still have the former kind of keys.
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return { apikey: legacy, Authorization: `Bearer ${legacy}` };
}

async function call(path: string, body: unknown, headers = {}): Promise<Response> {
  const response = await request(`${Deno.env.get("SUPABASE_URL")}/rest/v1/${path}`, {
    method: "POST",
    headers: { ...apiHeaders(), "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    timeout: 10,
  });
  if (!response.ok) throw new UpstreamError(`Database, ${path}`, response.status);
  return response;
}

// False when `limit` calls were already made in the last 24 hours.
export async function useQuota(key: string, limit: number, cost = 1): Promise<boolean> {
  const body = { p_key: key, p_limit: limit, p_cost: cost };
  return await jsonOf(await call("rpc/use_quota", body));
}

export async function countCalculation(userId: string, cost = 1): Promise<void> {
  if (!(await useQuota(`user:${userId}`, DAILY_LIMIT, cost))) throw new HttpError(429, null);
}

export type CachedPlaces = { x: number; y: number; group: PoiGroup; pois: Place[] };

export async function readPlaces(
  { x1, y1, x2, y2 }: Tiles,
  groups: PoiGroup[],
): Promise<CachedPlaces[]> {
  const body = { p_x1: x1, p_y1: y1, p_x2: x2, p_y2: y2, p_groups: groups };
  try {
    return await jsonOf(await call("rpc/read_poi_cache", body));
  } catch (error) {
    if (!(error instanceof UpstreamError)) throw error;
    console.warn(`Searching without the cache: ${error.message}`);
    return [];
  }
}

export async function writePlaces(
  entries: { tile: Tile; group: PoiGroup; pois: Place[] }[],
): Promise<void> {
  const fetched_at = new Date().toISOString();
  const rows = entries.map(({ tile: [tile_x, tile_y], group, pois }) => ({
    tile_x,
    tile_y,
    poi_group: group,
    pois,
    fetched_at,
  }));
  try {
    const path = "poi_cache?on_conflict=tile_x,tile_y,poi_group";
    await call(path, rows, { Prefer: "resolution=merge-duplicates,return=minimal" });
  } catch (error) {
    if (!(error instanceof UpstreamError)) throw error;
    console.warn(`Places not kept: ${error.message}`);
  }
}
