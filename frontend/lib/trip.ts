import type { HousingMarker } from "./housing";
import type { Person } from "./people";

type Pair<T> = [T, T];

export function tripTimes(h: HousingMarker): Pair<number> {
  return [h.timeToWork1Minutes, h.timeToWork2Minutes];
}

// Why a housing is in or out of the zone, in a few words.
export function tripVerdict(
  h: HousingMarker,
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

// Indexes of the housings, those in the zone first, then by how evenly the two
// trips are shared. Outdated times cannot be compared: they go last.
export function byBalance(items: HousingMarker[]): number[] {
  const rank = (h: HousingMarker) => (h.timesOutdated ? 2 : h.inZone ? 0 : 1);
  const gap = (h: HousingMarker) => Math.abs(h.timeToWork1Minutes - h.timeToWork2Minutes);
  return items
    .map((_, i) => i)
    .sort((a, b) => rank(items[a]) - rank(items[b]) || gap(items[a]) - gap(items[b]));
}
