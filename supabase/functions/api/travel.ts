// Which service answers for each travel mode, and what happens when it fails.
import * as geoapify from "./geoapify.ts";
import { HttpError, type Point, UpstreamError } from "./http.ts";
import * as ign from "./ign.ts";
import * as transitous from "./transitous.ts";

export const TRAVEL_MODES = ["transit", "walk", "bicycle", "drive"] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number];

function logFallback(mode: TravelMode, error: unknown): void {
  // An answer that was not what was expected can fail anywhere. Its message is left out.
  const reason = error instanceof UpstreamError ? error.message : (error as Error).name;
  console.warn(`Geoapify takes over for ${mode}: ${reason}`);
}

export async function fetchZone(
  work: Point,
  minutes: number,
  mode: TravelMode,
  arriveAt: string,
): Promise<{ isochrone: object; estimated: boolean }> {
  if (mode !== "bicycle") {
    try {
      const geometry = mode === "transit"
        ? await transitous.fetchZone(work, minutes, arriveAt)
        : await ign.fetchZone(work, minutes, mode);
      const feature = { type: "Feature", properties: {}, geometry };
      return { isochrone: { type: "FeatureCollection", features: [feature] }, estimated: false };
    } catch (error) {
      logFallback(mode, error);
    }
  }
  // Without the timetable, a transit zone is only an estimate.
  return {
    isochrone: await geoapify.fetchZone(work, minutes, mode),
    estimated: mode === "transit",
  };
}

// The trip is null when only its duration is known.
type Travel = { seconds: number; trip: transitous.Trip | null };

// Null when this mode has no route.
export async function travel(
  home: Point,
  work: Point,
  mode: TravelMode,
  arriveAt: string,
): Promise<Travel | null> {
  if (mode !== "bicycle") {
    try {
      if (mode === "transit") return await transitous.fetchTrip(home, work, arriveAt);
      const route = await ign.fetchRoute(home, work, mode);
      return route && { seconds: route.seconds, trip: { mode, legs: [], path: route.path } };
    } catch (error) {
      logFallback(mode, error);
    }
  }
  const seconds = await geoapify.fetchSeconds(home, work, mode);
  if (seconds === null) return null;
  return { seconds, trip: mode === "transit" ? null : { mode, legs: [], path: null } };
}

export async function bestTravel(
  home: Point,
  work: Point,
  modes: TravelMode[],
  arriveAt: string,
  workLabel: string,
): Promise<{ minutes: number; trip: transitous.Trip | null }> {
  const travels = await Promise.all(modes.map((mode) => travel(home, work, mode, arriveAt)));
  const [best] = travels.filter((t) => t !== null).sort((a, b) => a.seconds - b.seconds);
  if (!best) {
    throw new HttpError(
      404,
      `Aucun itinéraire trouvé vers le ${workLabel} avec les moyens de transport choisis.`,
    );
  }
  return { minutes: Math.round(best.seconds / 60), trip: best.trip };
}
