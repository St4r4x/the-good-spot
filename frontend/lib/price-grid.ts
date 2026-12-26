// Prices of flats are published by squares of about 200 m or more, and by sizes. Shared by
// scripts/prices.mjs, which writes the files, and lib/prices.ts, which reads them.

// In degrees, at the latitude of Paris.
const STEP = { lat: 0.0018, lon: 0.0027 };

// How many of these steps a square has on each side, and how far to look for sales: further,
// it is another neighbourhood. New flats are sold in fewer places. `prefix` names the files.
export const MARKETS = {
  old: { prefix: "prices", side: 1, meters: 1000 },
  new: { prefix: "prices-new", side: 2, meters: 3000 },
};

export type Market = keyof typeof MARKETS;

export type Square = [row: number, column: number];

export const squareOf = (lat: number, lon: number, side = 1): Square => [
  Math.floor(lat / STEP.lat / side),
  Math.floor(lon / STEP.lon / side),
];

export const middleOfSquare = ([row, column]: Square, side = 1): [lat: number, lon: number] => [
  (row + 0.5) * STEP.lat * side,
  (column + 0.5) * STEP.lon * side,
];

export const squareKey = (square: Square) => square.join("_");

// How many sales each price sums up. Enough that none of them can be told apart.
export const SALES = 30;

// Up to `below` m², a flat is compared with those `from` to `to`: small flats cost more by m².
export const SIZES = [
  { below: 30, from: 0, to: 35 },
  { below: 45, from: 25, to: 50 },
  { below: 65, from: 40, to: 72 },
  { below: 90, from: 58, to: 100 },
  { below: Infinity, from: 80, to: 400 },
];

// For each of SIZES, the quarter, the middle and the three quarters of the prices, in tens of
// euros by m², then how far the sales are from the middle of the square, in tens of meters.
// 0 without enough sales.
export type SquarePrices = [trend: number, ...sizes: ([number, number, number, number] | 0)[]];

export type PricesFile = {
  // Change of the price in a year, in percent, for a town or its department. None for the new
  // flats.
  trends: [name: string, percent: number][];
  squares: Record<string, SquarePrices>;
};

// The months of the sales, as YYYY-MM.
export type PricesIndex = { from: string; until: string; source: string };
