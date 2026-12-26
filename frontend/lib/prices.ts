import type { Home } from "./housing";
import { loadPlacesFile } from "./places";
import { metersBetween } from "./pois";
import {
  middleOfSquare,
  SIZES,
  squareKey,
  squareOf,
  type PricesFile,
  type PricesIndex,
  type SquarePrices,
} from "./price-grid";
import { DEPARTMENTS, parseAddress } from "./schools";

export type AreaPrices = Pick<PricesIndex, "from" | "until"> & {
  trend: PricesFile["trends"][number] | null;
  sizes: SquarePrices[number][];
  // From the housing to the middle of its square.
  offset: number;
};

// What flats were sold for around a housing. Null where it is not known: outside of
// Île-de-France, or without a street.
export async function pricesAround(home: Home): Promise<AreaPrices | null> {
  const department = parseAddress(home.resolvedAddress)?.department;
  if (!department || !DEPARTMENTS.includes(department)) return null;
  const [{ from, until }, { trends, squares }] = await Promise.all([
    loadPlacesFile<PricesIndex>("prices"),
    loadPlacesFile<PricesFile>(`prices-${department}`),
  ]);
  const square = squareOf(home.lat, home.lon);
  const [lat, lon] = middleOfSquare(square);
  const [trend, ...sizes] = squares[squareKey(square)] ?? [];
  return {
    from,
    until,
    trend: trend === undefined ? null : trends[trend],
    sizes,
    offset: metersBetween([home.lon, home.lat], [lon, lat]),
  };
}

// By m²: half of the sales are between `low` and `high`, all at less than `meters`.
export type Neighbours = { low: number; middle: number; high: number; meters: number };

// Null when too few flats of this size were sold around.
export function neighboursOf({ sizes, offset }: AreaPrices, surface: number): Neighbours | null {
  const prices = sizes[SIZES.findIndex(({ below }) => surface < below)];
  if (!prices || typeof prices === "number") return null;
  const [low, middle, high, meters] = prices.map((n) => n * 10);
  return { low, middle, high, meters: Math.ceil((meters + offset) / 50) * 50 };
}

export const priceByMeter = (price: number, surface: number) => Math.round(price / surface / 10) * 10;

// Nothing is for sale at this price in Île-de-France.
export const isRent = (byMeter: number) => byMeter < 500;

// Closer, two flats have the same price.
const SAME_PERCENT = 3;

function label(byMeter: number, middle: number): string {
  const percent = Math.round((byMeter / middle - 1) * 100);
  if (Math.abs(percent) < SAME_PERCENT) return "Au prix des ventes voisines";
  return `${Math.abs(percent)}\u00a0% ${percent > 0 ? "au-dessus" : "en dessous"} des ventes voisines`;
}

// Where each price is on a line from 0 to 100, with the middle of the sales at 50.
export function pricePositions({ low, middle, high }: Neighbours, byMeter = middle) {
  const reach = Math.max(2 * (high - low), 1.25 * Math.abs(byMeter - middle), 1);
  const positionOf = (price: number) => 50 + (50 * (price - middle)) / reach;
  return { low: positionOf(low), middle: 50, high: positionOf(high), home: positionOf(byMeter) };
}

export function comparePrice(price: number, surface: number, neighbours: Neighbours) {
  const byMeter = priceByMeter(price, surface);
  return {
    byMeter,
    label: label(byMeter, neighbours.middle),
    positions: pricePositions(neighbours, byMeter),
  };
}

export function trendLabel([name, percent]: NonNullable<AreaPrices["trend"]>): string {
  if (percent === 0) return `${name} : prix stables en un an.`;
  return `${name} : ${percent > 0 ? "+" : "−"}${Math.abs(percent)}\u00a0% en un an.`;
}
