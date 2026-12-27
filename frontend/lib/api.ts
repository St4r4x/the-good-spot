import type { Itinerary } from "./itinerary";
import type { PlaceTrip } from "./my-places";
import { supabase } from "./supabase/client";
import type { TravelSettings } from "./sync";

// The Edge Function in supabase/functions/api.
const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/api`;

export type TravelMode = "transit" | "walk" | "bicycle" | "drive";

export type IsochroneResult = {
  resolved_address: string;
  lat: number;
  lon: number;
  isochrone: GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
  // The timetables did not answer, so the zone does not follow them.
  estimated: boolean;
};

export type HousingResult = {
  resolved_address: string;
  lat: number;
  lon: number;
  time_to_work1_minutes: number;
  time_to_work2_minutes: number;
  // Null when only the duration is known.
  trip_to_work1: Itinerary | null;
  trip_to_work2: Itinerary | null;
};

export type PoiGroup =
  | "school"
  | "childcare"
  | "playground"
  | "parks"
  | "market"
  | "grocery"
  | "supermarket"
  | "bakery"
  | "food_shop"
  | "padel"
  | "gym"
  | "pool"
  | "sport"
  | "health"
  | "catering"
  | "public_transport"
  | "culture";

export type Poi = {
  lat: number;
  lon: number;
  name: string | null;
  group: PoiGroup;
  sport?: string | null;
  // For schoolSheet in lib/schools.ts.
  schoolId?: string | null;
};

export class ApiError extends Error {}

async function authHeaders(): Promise<HeadersInit> {
  if (!supabase) return {};
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session ? { Authorization: `Bearer ${session.access_token}` } : {};
}

export function errorMessage(status: number, detail: unknown): string {
  if (status === 401) return "Votre session a expiré. Reconnectez-vous.";
  if (typeof detail === "string" && detail) return detail;
  // The daily limit of this person comes without a detail.
  if (status === 429) {
    return "Vous avez atteint la limite de calculs pour aujourd'hui. Réessayez demain.";
  }
  return "Une erreur est survenue. Réessayez dans quelques instants.";
}

async function parseErrorOrThrow(resp: Response): Promise<never> {
  const body = await resp.json().catch(() => null);
  throw new ApiError(errorMessage(resp.status, body?.detail));
}

type ZoneInputs = [address: string, minutes: number, mode: TravelMode, arriveAt: string];

async function requestZone(...inputs: ZoneInputs): Promise<IsochroneResult> {
  const [address, minutes, mode, arriveAt] = inputs;
  const params = new URLSearchParams({
    address,
    minutes: String(minutes),
    mode,
    arrive_at: arriveAt,
  });
  const resp = await fetch(`${API_URL}/zone?${params}`, { headers: await authHeaders() });
  if (!resp.ok) return parseErrorOrThrow(resp);
  return resp.json();
}

const preparedZones = new Map<string, Promise<IsochroneResult>>();

// Asked for before it is needed. What goes wrong is left for the next request to find.
export function prepareIsochrone(...inputs: ZoneInputs): void {
  const key = inputs.join("|");
  if (preparedZones.has(key)) return;
  const zone = requestZone(...inputs);
  preparedZones.set(key, zone);
  zone.catch(() => preparedZones.delete(key));
}

export function fetchIsochrone(...inputs: ZoneInputs): Promise<IsochroneResult> {
  const key = inputs.join("|");
  const prepared = preparedZones.get(key);
  // Only once: the next one can be there to know better.
  preparedZones.delete(key);
  return prepared ?? requestZone(...inputs);
}

// Times in the result are the best ones among each workplace's own modes.
export async function fetchHousing(
  address: string,
  work1: { lat: number; lon: number },
  work2: { lat: number; lon: number },
  settings: [TravelSettings, TravelSettings]
): Promise<HousingResult> {
  const params = new URLSearchParams({
    address,
    work1_lat: String(work1.lat),
    work1_lon: String(work1.lon),
    work2_lat: String(work2.lat),
    work2_lon: String(work2.lon),
    modes1: settings[0].modes.join(","),
    modes2: settings[1].modes.join(","),
    arrive_at1: settings[0].arriveAt,
    arrive_at2: settings[1].arriveAt,
  });
  const resp = await fetch(`${API_URL}/housing?${params}`, { headers: await authHeaders() });
  if (!resp.ok) return parseErrorOrThrow(resp);
  return resp.json();
}

export type AddressResult = Pick<IsochroneResult, "resolved_address" | "lat" | "lon">;

export async function fetchPlace(address: string): Promise<AddressResult> {
  const resp = await fetch(`${API_URL}/place?${new URLSearchParams({ address })}`, {
    headers: await authHeaders(),
  });
  if (!resp.ok) return parseErrorOrThrow(resp);
  return resp.json();
}

type Coordinates = { lat: number; lon: number };

// `home` and `place` are positions in the lists. Trips that could not be computed are
// left out, and null means that there is no route.
export async function fetchPlaceTrips(
  homes: Coordinates[],
  places: Coordinates[]
): Promise<{ home: number; place: number; trip: PlaceTrip | null }[]> {
  const list = (points: Coordinates[]) => points.map(({ lat, lon }) => `${lat},${lon}`).join(";");
  const params = new URLSearchParams({ homes: list(homes), places: list(places) });
  const resp = await fetch(`${API_URL}/trips?${params}`, { headers: await authHeaders() });
  if (!resp.ok) return parseErrorOrThrow(resp);
  return (await resp.json()).trips;
}

// `partial`: some places are missing.
export type PoiSearch = { pois: Poi[]; partial: boolean };

// For what is outside the files of lib/places.ts.
export async function fetchPois(
  bbox: [number, number, number, number],
  groups: PoiGroup[]
): Promise<PoiSearch> {
  const params = new URLSearchParams({
    bbox: bbox.join(","),
    groups: groups.join(","),
  });
  const resp = await fetch(`${API_URL}/pois?${params}`, { headers: await authHeaders() });
  if (!resp.ok) return parseErrorOrThrow(resp);
  return resp.json();
}
