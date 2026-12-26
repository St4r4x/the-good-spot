// How long it takes from each home to the places a person added: a club, relatives.
import { HttpError, type Point } from "./http.ts";
import { travel } from "./travel.ts";

// Beyond, public transport is worth looking up.
const MAX_WALK_MINUTES = 20;
// People go there after work.
const ARRIVAL = "19:00";
// Transitous refuses more in the same second.
const AT_ONCE = 4;

type PlaceTrip = { minutes: number; mode: "walk" | "transit" };

// `home` and `place` are positions in the request. The trip is null without any route.
export type HomeToPlace = { home: number; place: number; trip: PlaceTrip | null };

async function tripBetween(home: Point, place: Point): Promise<PlaceTrip | null> {
  const minutesOf = ({ seconds }: { seconds: number }) => Math.round(seconds / 60);
  const walk = await travel(home, place, "walk", ARRIVAL);
  if (walk && minutesOf(walk) <= MAX_WALK_MINUTES) {
    return { minutes: minutesOf(walk), mode: "walk" };
  }
  const ride = await travel(home, place, "transit", ARRIVAL);
  if (walk && (!ride || walk.seconds <= ride.seconds)) {
    return { minutes: minutesOf(walk), mode: "walk" };
  }
  return ride &&
    { minutes: minutesOf(ride), mode: ride.trip?.mode === "walk" ? "walk" : "transit" };
}

// Leaves out the trips that no service could compute: one of them does not lose the
// others, and the page asks for it again later.
export async function tripsBetween(homes: Point[], places: Point[]): Promise<HomeToPlace[]> {
  const left = homes.flatMap((_, home) => places.map((_, place) => ({ home, place })));
  const found: HomeToPlace[] = [];
  async function computeNext(): Promise<void> {
    for (let next = left.shift(); next; next = left.shift()) {
      try {
        found.push({ ...next, trip: await tripBetween(homes[next.home], places[next.place]) });
      } catch (error) {
        // Already logged where it happened.
        if (!(error instanceof HttpError)) throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, computeNext));
  return found;
}
