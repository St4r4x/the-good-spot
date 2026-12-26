// Where a trip goes, on the map.
import * as turf from "@turf/turf";
import { isRide, type Itinerary, type Path, type Ride } from "./itinerary";

type LatLon = [lat: number, lon: number];

// https://developers.google.com/maps/documentation/utilities/polylinealgorithm
export function decodePath({ points, precision }: Path): LatLon[] {
  const decoded: LatLon[] = [];
  const position = [0, 0];
  let axis = 0;
  let value = 0;
  let shift = 0;
  for (const character of points) {
    const chunk = character.charCodeAt(0) - 63;
    value += (chunk & 31) * 2 ** shift;
    shift += 5;
    // More of the same number follows.
    if (chunk >= 32) continue;
    position[axis] += value % 2 ? -(value + 1) / 2 : value / 2;
    if (axis === 1) decoded.push(position.map((n) => n / 10 ** precision) as LatLon);
    axis = 1 - axis;
    value = shift = 0;
  }
  return decoded;
}

export type TripLine = { points: LatLon[]; onFoot: boolean; ride?: Ride };

export function tripLines(itinerary: Itinerary | null): TripLine[] {
  if (!itinerary) return [];
  const { mode, legs, path } = itinerary;
  if (path) return [{ points: decodePath(path), onFoot: mode === "walk" }];
  return legs.flatMap((step) => {
    if (!step.path) return [];
    const points = decodePath(step.path);
    return [isRide(step) ? { points, onFoot: false, ride: step } : { points, onFoot: true }];
  });
}

// Tested before version 2.7.0. An outline that does not exist is null.
export function isUntraced({ mode, legs, path }: Itinerary): boolean {
  return mode === "transit" ? legs.some((step) => step.path === undefined) : path === undefined;
}

export function middleOf(points: LatLon[]): LatLon {
  const line = turf.lineString(points.map(([lat, lon]) => [lon, lat]));
  const [lon, lat] = turf.along(line, turf.length(line) / 2).geometry.coordinates;
  return [lat, lon];
}
