import { isTownOnly, type HousingMarker } from "./housing";
import type { Person } from "./people";

type Pair<T> = [T, T];

export type HomeTrips = Pick<
  HousingMarker,
  "timeToWork1Minutes" | "timeToWork2Minutes" | "timesOutdated" | "inZone"
> &
  Partial<Pick<HousingMarker, "locationMeters">>;

export function tripTimes(h: HomeTrips): Pair<number> {
  return [h.timeToWork1Minutes, h.timeToWork2Minutes];
}

// "environ 20 min" when it is from the centre of the town.
export const minutesLabel = (minutes: number, { locationMeters = null }: HomeTrips) =>
  `${isTownOnly({ locationMeters }) ? "environ " : ""}${minutes} min`;

// Why a housing is in or out of the zone, in a few words.
export function tripVerdict(
  h: HomeTrips,
  limits: Pair<number>,
  people: Pair<Person>
): string {
  if (h.inZone) return "Dans la zone";
  if (h.timesOutdated) return "Hors zone";
  const excess = tripTimes(h).map((time, i) => time - limits[i]);
  if (excess.every((minutes) => minutes > 0)) return "Trop loin pour vous deux";
  const late = excess.findIndex((minutes) => minutes > 0);
  return late < 0 ? "Hors zone" : `${excess[late]} min de trop pour ${people[late].inSentence}`;
}

// The same for a point on the map, from the outline of each person's zone.
export function pointVerdict(isInside: Pair<boolean>, people: Pair<Person>): string {
  if (isInside.every(Boolean)) return "Assez près pour vous deux";
  if (!isInside.some(Boolean)) return "Trop loin pour vous deux";
  const [near, far] = isInside[0] ? people : [people[1], people[0]];
  return `Assez près pour ${near.inSentence}, trop loin pour ${far.inSentence}`;
}

// Room taken by the house and the person's badge, as a share of a side.
const NEAREST = 0.16;

// Where each trip ends and where its limit is, from the house (0) to the edge
// of the diagram (1). Both sides share one scale, so lengths can be compared.
export function tripPositions(times: Pair<number>, limits: Pair<number>) {
  const longest = Math.max(...limits) * 1.15;
  const position = (minutes: number) =>
    NEAREST + (1 - NEAREST) * Math.min(minutes / longest, 1);
  return {
    trips: times.map(position) as Pair<number>,
    limits: limits.map(position) as Pair<number>,
  };
}
