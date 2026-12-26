// Public transport times from Transitous, computed from official timetables.
//
// Their terms (https://transitous.org/api/): open source and non-commercial projects
// only, requests that say who calls and how to reach them, a visible link to their
// sources, and an agreement above 720 requests a day.
import { useQuota } from "./database.ts";
import { jsonOf, type Params, type Path, type Point, request, UpstreamError } from "./http.ts";
import { type MultiPolygon, reachOnFoot, zoneOf } from "./zone.ts";

const API_URL = "https://api.transitous.org/api/v1";
const HEADERS = { "User-Agent": "the-good-spot/2.7.0 (+https://github.com/St4r4x/the-good-spot)" };
const TIMEOUT = 15;
// Everyone together, a little below their threshold.
const DAILY_LIMIT = 700;

// They also refuse a few calls in the same second, and two people already make four.
const RETRY_DELAYS = [1000, 2000];

// The time to a stop includes the wait between the arrival and the requested time.
// Asking for a second, earlier time removes most of it where services are rare.
const ARRIVALS_MINUTES_EARLIER = [0, 10];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// Christmas week has a reduced timetable. Public holidays that move every year never
// fall on a Tuesday.
const HOLIDAYS = /-(01-01|05-01|05-08|07-14|08-15|11-01|11-11|12-(2[4-9]|3[01]))$/;

const KINDS: Record<string, string> = {
  SUBWAY: "metro",
  TRAM: "tram",
  BUS: "bus",
  COACH: "coach",
  FERRY: "ferry",
  CABLE_CAR: "cable",
  AERIAL_LIFT: "cable",
  FUNICULAR: "cable",
  RAIL: "train",
  REGIONAL_RAIL: "train",
  REGIONAL_FAST_RAIL: "train",
  SUBURBAN: "train",
  METRO: "train",
  LONG_DISTANCE: "train",
  HIGHSPEED_RAIL: "train",
  NIGHT_RAIL: "train",
};

type Leg = {
  mode: string;
  startTime: string;
  endTime: string;
  // In seconds.
  duration: number;
  from: { name: string };
  to: { name: string };
  tripTo?: { name: string };
  headsign?: string;
  routeShortName?: string;
  routeColor?: string;
  routeTextColor?: string;
  legGeometry?: Path;
};
type Itinerary = {
  duration: number;
  startTime: string;
  endTime: string;
  transfers: number;
  legs: Leg[];
};
type Step = Record<string, unknown> & { path: Path | null };
// By public transport, each step has its own path instead.
export type Trip = {
  mode: string;
  departure?: string;
  arrival?: string;
  transfers?: number;
  legs: Step[];
  path?: Path | null;
};

// The database refuses a trip of 20,000 characters. Two hours in trains take 12,000.
const MAX_CHARACTERS = 18_000;

// "2027-01-05 08:31"
const PARIS = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "short",
});
const parisTime = (instant: string) => PARIS.format(new Date(instant)).slice(11);
export const today = () => PARIS.format(new Date()).slice(0, 10);

// The next ordinary Tuesday: timetables only cover the coming weeks.
export function referenceDay(today: string): string {
  let day = Date.parse(today);
  const iso = () => new Date(day).toISOString().slice(0, 10);
  do day += DAY; while (new Date(day).getUTCDay() !== 2 || HOLIDAYS.test(iso()));
  return iso();
}

export function arrivalInstant(arriveAt: string, day: string, minutesEarlier = 0): string {
  const asUtc = Date.parse(`${day}T${arriveAt}Z`);
  const offset = Date.parse(`${PARIS.format(asUtc).replace(" ", "T")}Z`) - asUtc;
  const instant = asUtc - offset - minutesEarlier * MINUTE;
  return `${new Date(instant).toISOString().slice(0, 19)}Z`;
}

async function get(path: string, params: Params): Promise<Response> {
  const ask = () => request(`${API_URL}/${path}`, { params, headers: HEADERS, timeout: TIMEOUT });
  let response = await ask();
  for (const delay of RETRY_DELAYS) {
    if (response.status !== 429) break;
    await response.body?.cancel();
    // Not all at the same time again.
    await new Promise((resolve) => setTimeout(resolve, delay * (1 + Math.random() / 2)));
    response = await ask();
  }
  return response;
}

async function countRequests(count: number): Promise<void> {
  if (!(await useQuota("transitous", DAILY_LIMIT, count))) {
    throw new UpstreamError("Daily limit of Transitous");
  }
}

// Answers weigh up to 10 MB each, and a function has 256 MB for everyone it serves at
// the same time: they are read one after the other.
let reading: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(read: () => Promise<T>): Promise<T> {
  const result = reading.then(read);
  reading = result.catch(() => {});
  return result;
}

// What can be reached in time, on foot around each stop.
export async function fetchZone(
  work: Point,
  minutes: number,
  arriveAt: string,
  day = referenceDay(today()),
): Promise<MultiPolygon> {
  await countRequests(ARRIVALS_MINUTES_EARLIER.length);
  const circles = reachOnFoot(work, minutes);
  await Promise.all(ARRIVALS_MINUTES_EARLIER.map(async (earlier) => {
    const response = await get("one-to-all", {
      one: String(work),
      time: arrivalInstant(arriveAt, day, earlier),
      arriveBy: true,
      maxTravelTime: minutes,
    });
    await oneAtATime(async () => {
      const { all } = await jsonOf(response);
      if (!Array.isArray(all)) throw new UpstreamError("Unexpected answer");
      circles.add(all);
    });
  }));
  return zoneOf(circles);
}

function kindOf({ mode, routeShortName }: Leg): string {
  const kind = KINDS[mode] ?? "other";
  return kind === "train" && /^[A-E]$/.test(routeShortName ?? "") ? "rer" : kind;
}

function directionOf({ headsign, tripTo }: Leg): string | null {
  // Trains show a mission code, such as VONY, instead of where they go.
  const isUseful = headsign && !/^[A-Z]{4}$/.test(headsign);
  return (isUseful ? headsign : tripTo?.name || headsign) || null;
}

const pathOf = ({ legGeometry }: Leg): Path | null =>
  legGeometry ? { points: legGeometry.points, precision: legGeometry.precision } : null;

function stepsOf({ startTime, legs }: Itinerary): Step[] {
  const steps: Step[] = [];
  let previousEnd = startTime;
  for (const leg of legs) {
    const minutes = Math.round(leg.duration / 60);
    if (leg.mode !== "WALK") {
      steps.push({
        kind: kindOf(leg),
        line: leg.routeShortName || null,
        color: leg.routeColor || null,
        text_color: leg.routeTextColor || null,
        direction: directionOf(leg),
        from: leg.from.name,
        to: leg.to.name,
        minutes,
        wait_minutes: Math.round((Date.parse(leg.startTime) - Date.parse(previousEnd)) / MINUTE),
        path: pathOf(leg),
      });
    } else if (minutes) {
      const to = leg.to.name === "END" ? null : leg.to.name;
      steps.push({ kind: "walk", minutes, to, path: pathOf(leg) });
    }
    previousEnd = leg.endTime;
  }
  if (JSON.stringify(steps).length <= MAX_CHARACTERS) return steps;
  return steps.map((step) => ({ ...step, path: null }));
}

// The best trip. Null without any route.
export async function fetchTrip(
  home: Point,
  work: Point,
  arriveAt: string,
  day = referenceDay(today()),
): Promise<{ seconds: number; trip: Trip } | null> {
  await countRequests(1);
  const time = arrivalInstant(arriveAt, day);
  const { itineraries, direct }: { itineraries?: Itinerary[]; direct?: Itinerary[] } = await jsonOf(
    await get("plan", {
      fromPlace: String(home),
      toPlace: String(work),
      time,
      arriveBy: true,
      numItineraries: 5,
    }),
  );
  if (!Array.isArray(itineraries)) throw new UpstreamError("Unexpected answer");

  const earliest = Date.parse(time) - 60 * MINUTE;
  const usual = itineraries.filter((ride) => Date.parse(ride.endTime) >= earliest);
  // Walks first, and the order is kept: they win when they are as fast.
  const [best] = [...(direct ?? []), ...(usual.length ? usual : itineraries)].sort(
    (a, b) => a.duration - b.duration || a.transfers - b.transfers,
  );
  if (!best) return null;
  if (best.legs.every((leg) => leg.mode === "WALK")) {
    const trip = { mode: "walk", legs: [], path: pathOf(best.legs[0]) };
    return { seconds: best.duration, trip };
  }
  const trip = {
    mode: "transit",
    departure: parisTime(best.startTime),
    arrival: parisTime(best.endTime),
    transfers: best.transfers,
    legs: stepsOf(best),
  };
  return { seconds: best.duration, trip };
}
