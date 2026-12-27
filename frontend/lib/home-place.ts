import { MAX_METERS, type Home } from "./housing";
import { nearestAddress } from "./nearest-address";
import { metersBetween } from "./pois";

// Where a housing is, as far as it is known.
export type HomePlace = {
  // As it is tested.
  address: string;
  lat: number;
  lon: number;
  // Of INSEE. Null when it was not asked for.
  townCode: string | null;
  // How far from there it can be. Null when it is that address.
  meters: number | null;
};

type Point = { lat: number; lon: number };

// When only the town is known: the most the database takes.
export const TOWN_METERS = 1000;
// How far the nearest address can be from where the housing is.
const MAX_GAP = 100;
// Within a building.
const SAME_ADDRESS_METERS = 15;

// The address to test for a housing that is within `meters` of a point. Null when there is none.
export async function placeNear({ lat, lon }: Point, meters: number): Promise<HomePlace | null> {
  const found = await nearestAddress(lat, lon);
  if (!found || found.distance > meters + MAX_GAP) return null;
  // It would be taken for the town alone.
  if (meters <= MAX_METERS && found.distance > MAX_METERS) return null;
  const { address, townCode, distance } = found;
  const most = Math.max(meters, distance);
  return {
    address,
    lat: found.lat,
    lon: found.lon,
    townCode,
    meters: most <= SAME_ADDRESS_METERS ? null : Math.min(Math.ceil(most / 10) * 10, TOWN_METERS),
  };
}

// The server looks for the address again, and can take it for another one.
export const isNearPlace = ({ lat, lon }: Home, place: HomePlace) =>
  metersBetween([lon, lat], [place.lon, place.lat]) <= MAX_GAP * 2 + (place.meters ?? 0);

// The circle under the pin of a map, in pixels.
const CIRCLE = 56;
const ZOOMS = { min: 12, max: 18 };

const metersByPixel = (lat: number, zoom: number) =>
  (156_543 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

// How well a point is shown on a map: the closer, the better.
export const metersAt = (lat: number, zoom: number) =>
  Math.min(Math.ceil((CIRCLE * metersByPixel(lat, zoom)) / 10) * 10, MAX_METERS);

export const pixelsFor = (lat: number, zoom: number, meters: number) => meters / metersByPixel(lat, zoom);

// Where the circle is about as large as what is known.
export function zoomFor(lat: number, meters: number): number {
  let zoom = ZOOMS.max;
  while (zoom > ZOOMS.min && CIRCLE * metersByPixel(lat, zoom) < meters * 0.8) zoom -= 1;
  return zoom;
}
