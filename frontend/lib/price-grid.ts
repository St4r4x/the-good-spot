// Prices of flats are published by squares of about 200 m and by sizes. Shared by
// scripts/prices.mjs, which writes the files, and lib/prices.ts, which reads them.

// In degrees, at the latitude of Paris.
const STEP = { lat: 0.0018, lon: 0.0027 };

export type Square = [row: number, column: number];

export const squareOf = (lat: number, lon: number): Square => [
  Math.floor(lat / STEP.lat),
  Math.floor(lon / STEP.lon),
];

export const middleOfSquare = ([row, column]: Square): [lat: number, lon: number] => [
  (row + 0.5) * STEP.lat,
  (column + 0.5) * STEP.lon,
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
  // Change of the price in a year, in percent, for a town or its department.
  trends: [name: string, percent: number][];
  squares: Record<string, SquarePrices>;
};

// The months of the sales, as YYYY-MM.
export type PricesIndex = { from: string; until: string; source: string };
