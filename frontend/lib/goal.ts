import type { HousingDetails } from "./housing-details";
import { isRent } from "./prices";

// What they are looking for. Null for both, or when it was not asked.
export type Goal = "buy" | "rent";

export const goalOf = (value: string | null | undefined): Goal | null =>
  value === "buy" || value === "rent" ? value : null;

export const isRented = (amount: Pick<HousingDetails, "price" | "surface">, goal: Goal | null) =>
  goal === "rent" || isRent(amount);
