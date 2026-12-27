import type { Home, HousingMarker } from "./housing";
import type { HousingDetails } from "./housing-details";
import { loadPlacesFile } from "./places";
import { metersBetween } from "./pois";
import {
  MARKETS,
  middleOfSquare,
  SIZES,
  squareKey,
  squareOf,
  type Market,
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

// What old or new flats were sold for around a housing. Null where it is not known: outside of
// Île-de-France, or without a street.
export async function pricesAround(home: Home, market: Market = "old"): Promise<AreaPrices | null> {
  const department = parseAddress(home.resolvedAddress)?.department;
  if (!department || !DEPARTMENTS.includes(department)) return null;
  const { prefix, side } = MARKETS[market];
  const [{ from, until }, { trends, squares }] = await Promise.all([
    loadPlacesFile<PricesIndex>("prices"),
    loadPlacesFile<PricesFile>(`${prefix}-${department}`),
  ]);
  const square = squareOf(home.lat, home.lon, side);
  const [lat, lon] = middleOfSquare(square, side);
  const [trend, ...sizes] = squares[squareKey(square)] ?? [];
  return {
    from,
    until,
    trend: trends[trend] ?? null,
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

// Nothing is for sale at this price by m² in Île-de-France.
export const isRent = ({ price, surface }: Pick<HousingDetails, "price" | "surface">) =>
  price !== null && surface !== null && priceByMeter(price, surface) < 500;

// Closer, two flats have the same price.
const SAME_PERCENT = 3;

export const SALES_LABELS: Record<Market, string> = {
  old: "ventes voisines",
  new: "ventes neuves voisines",
};

function label(byMeter: number, middle: number, market: Market): string {
  const percent = Math.round((byMeter / middle - 1) * 100);
  const sales = `des ${SALES_LABELS[market]}`;
  if (Math.abs(percent) < SAME_PERCENT) return `Au prix ${sales}`;
  return `${Math.abs(percent)}\u00a0% ${percent > 0 ? "au-dessus" : "en dessous"} ${sales}`;
}

// For what new and old flats of the same size are sold for in the same place.
export function newPriceLabel(ofNew: number, old: number): string {
  const percent = Math.round((ofNew / old - 1) * 100);
  if (Math.abs(percent) < SAME_PERCENT) return "Le neuf est ici au même prix.";
  return `Le neuf coûte ici ${Math.abs(percent)}\u00a0% de ${percent > 0 ? "plus" : "moins"}.`;
}

// Where each price is on a line from 0 to 100, with the middle of the sales at 50.
export function pricePositions({ low, middle, high }: Neighbours, byMeter = middle) {
  const reach = Math.max(2 * (high - low), 1.25 * Math.abs(byMeter - middle), 1);
  const positionOf = (price: number) => 50 + (50 * (price - middle)) / reach;
  return { low: positionOf(low), middle: 50, high: positionOf(high), home: positionOf(byMeter) };
}

export function comparePrice(
  price: number,
  surface: number,
  neighbours: Neighbours,
  market: Market = "old"
) {
  const byMeter = priceByMeter(price, surface);
  return {
    byMeter,
    label: label(byMeter, neighbours.middle, market),
    positions: pricePositions(neighbours, byMeter),
  };
}

// In a few words. Null when there is nothing to compare it with.
export function priceLabel(
  { details, isNew }: Pick<HousingMarker, "details" | "isNew">,
  area: AreaPrices
): string | null {
  const { price, surface } = details;
  if (price === null || surface === null || isRent(details)) return null;
  const neighbours = neighboursOf(area, surface);
  return neighbours && comparePrice(price, surface, neighbours, isNew ? "new" : "old").label;
}

export function trendLabel([name, percent]: NonNullable<AreaPrices["trend"]>): string {
  if (percent === 0) return `${name} : prix stables en un an.`;
  return `${name} : ${percent > 0 ? "+" : "−"}${Math.abs(percent)}\u00a0% en un an.`;
}
