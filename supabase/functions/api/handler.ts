import { userIdOf } from "./auth.ts";
import { countCalculation } from "./database.ts";
import { geocode } from "./geoapify.ts";
import { GROUPS, type PoiGroup } from "./groups.ts";
import { HttpError, type Point } from "./http.ts";
import { searchPlaces } from "./pois.ts";
import { type Bbox, tilesIn } from "./tiles.ts";
import { bestTravel, fetchZone, TRAVEL_MODES, type TravelMode } from "./travel.ts";
import { tripsBetween } from "./trips.ts";

const MAX_MINUTES = 60;
const DEFAULT_ARRIVAL = "09:00";
// Tiles times groups. The whole region for four groups, near what fits in memory.
const MAX_SEARCHES = 100_000;
// Homes times places.
const MAX_TRIPS = 20;

// The page is not on the same site. Requests carry a token, not a cookie, so another
// page could not make any in someone's name.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

type Result = { body: object; isLasting: boolean };

function textOf(params: URLSearchParams, name: string): string {
  const value = params.get(name)?.trim();
  if (!value) throw new HttpError(400, `Il manque ${name}`);
  return value;
}

function numberOf(text: string, name: string): number {
  const value = text.trim() ? Number(text) : NaN;
  if (!Number.isFinite(value)) throw new HttpError(400, `${name} doit être un nombre`);
  return value;
}

function modesOf(text: string): TravelMode[] {
  const modes = [...new Set(text.split(","))] as TravelMode[];
  if (modes.every((mode) => TRAVEL_MODES.includes(mode))) return modes;
  throw new HttpError(400, `mode doit être l'un de ${TRAVEL_MODES.join(", ")}`);
}

function arrivalOf(params: URLSearchParams, name: string): string {
  const arrival = params.get(name) ?? DEFAULT_ARRIVAL;
  if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(arrival)) return arrival;
  throw new HttpError(400, "L'heure d'arrivée doit être au format HH:MM");
}

function pointOf(params: URLSearchParams, name: string): Point {
  const coordinate = (part: string) => numberOf(textOf(params, name + part), name + part);
  return [coordinate("_lat"), coordinate("_lon")];
}

// "48.85,2.35;48.86,2.36"
function pointsOf(params: URLSearchParams, name: string): Point[] {
  return textOf(params, name).split(";").map((text) => {
    const point = text.split(",").map((part) => numberOf(part, name));
    if (point.length !== 2) throw new HttpError(400, `${name} doit contenir des lat,lon`);
    return point as Point;
  });
}

async function zone(params: URLSearchParams, userId: string): Promise<Result> {
  const address = textOf(params, "address");
  const minutes = numberOf(textOf(params, "minutes"), "minutes");
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) {
    throw new HttpError(400, `minutes doit être entre 1 et ${MAX_MINUTES}`);
  }
  const [mode] = modesOf(params.get("mode") ?? "transit");
  // Only matters for transit, the only mode with a timetable.
  const arriveAt = arrivalOf(params, "arrive_at");

  await countCalculation(userId);
  const { formatted, point } = await geocode(address);
  const { isochrone, estimated } = await fetchZone(point, minutes, mode, arriveAt);
  const [lat, lon] = point;
  return {
    body: { resolved_address: formatted, lat, lon, isochrone, estimated },
    isLasting: !estimated,
  };
}

async function housing(params: URLSearchParams, userId: string): Promise<Result> {
  const address = textOf(params, "address");
  const trips = [1, 2].map((i) => ({
    work: pointOf(params, `work${i}`),
    modes: modesOf(params.get(`modes${i}`) ?? params.get("mode") ?? "transit"),
    arriveAt: arrivalOf(params, `arrive_at${i}`),
    label: `lieu ${i}`,
  }));

  await countCalculation(userId);
  const { formatted, point } = await geocode(address);
  const [first, second] = await Promise.all(
    trips.map(({ work, modes, arriveAt, label }) =>
      bestTravel(point, work, modes, arriveAt, label)
    ),
  );
  return {
    body: {
      resolved_address: formatted,
      lat: point[0],
      lon: point[1],
      time_to_work1_minutes: first.minutes,
      time_to_work2_minutes: second.minutes,
      trip_to_work1: first.trip,
      trip_to_work2: second.trip,
    },
    isLasting: false,
  };
}

async function place(params: URLSearchParams, userId: string): Promise<Result> {
  const address = textOf(params, "address");
  await countCalculation(userId);
  const { formatted, point: [lat, lon] } = await geocode(address);
  return { body: { resolved_address: formatted, lat, lon }, isLasting: false };
}

async function trips(params: URLSearchParams, userId: string): Promise<Result> {
  const homes = pointsOf(params, "homes");
  const places = pointsOf(params, "places");
  const count = homes.length * places.length;
  if (count > MAX_TRIPS) throw new HttpError(400, `Pas plus de ${MAX_TRIPS} trajets à la fois`);
  // As for a housing, where one calculation gives two trips.
  await countCalculation(userId, Math.ceil(count / 2));
  return { body: { trips: await tripsBetween(homes, places) }, isLasting: false };
}

async function pois(params: URLSearchParams, userId: string): Promise<Result> {
  const bbox = textOf(params, "bbox").split(",").map((part) => numberOf(part, "bbox"));
  if (bbox.length !== 4) {
    throw new HttpError(400, "bbox doit contenir 4 valeurs : lon1,lat1,lon2,lat2");
  }
  const groups = [...new Set(textOf(params, "groups").split(","))] as PoiGroup[];
  const unknown = groups.filter((group) => !Object.hasOwn(GROUPS, group));
  if (unknown.length) throw new HttpError(400, `groups inconnu(s) : ${unknown.join(", ")}`);
  const { x1, y1, x2, y2 } = tilesIn(bbox as Bbox);
  if ((x2 - x1 + 1) * (y2 - y1 + 1) * groups.length > MAX_SEARCHES) {
    throw new HttpError(400, "La zone est trop grande pour y chercher autant de types de lieux.");
  }

  const body = await searchPlaces(userId, bbox as Bbox, groups);
  return { body, isLasting: !body.partial };
}

const ROUTES: Record<string, (params: URLSearchParams, userId: string) => Promise<Result>> = {
  zone,
  housing,
  place,
  trips,
  pois,
};

async function answer(request: Request): Promise<Response> {
  if (request.method !== "GET") throw new HttpError(405, "Méthode non prise en charge.");
  const { pathname, searchParams } = new URL(request.url);
  const name = pathname.split("/").at(-1)!;
  if (!Object.hasOwn(ROUTES, name)) throw new HttpError(404, "Adresse inconnue.");
  const userId = await userIdOf(request);
  if (!userId) throw new HttpError(401, "Authentification requise.");
  const { body, isLasting } = await ROUTES[name](searchParams, userId);
  // The browser keeps it, so that opening the page again does not compute it again.
  const cache = isLasting ? "private, max-age=86400" : "no-store";
  return Response.json(body, { headers: { ...CORS, "Cache-Control": cache } });
}

export async function handle(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    return await answer(request);
  } catch (error) {
    const isExpected = error instanceof HttpError;
    if (!isExpected) console.error(`Unexpected: ${error instanceof Error ? error.stack : error}`);
    return Response.json(
      { detail: isExpected ? error.detail : null },
      {
        status: isExpected ? error.status : 500,
        headers: { ...CORS, "Cache-Control": "no-store" },
      },
    );
  }
}
