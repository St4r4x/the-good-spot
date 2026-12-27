import { expect, it } from "vitest";
import { goalOf, isRented } from "./goal";

const amount = (price: number | null, surface: number | null) => ({ price, surface });

it("only knows the two goals, and takes the rest for both", () => {
  expect(goalOf("buy")).toBe("buy");
  expect(goalOf("rent")).toBe("rent");
  expect([goalOf(null), goalOf(undefined), goalOf("other")]).toEqual([null, null, null]);
});

it("takes an amount for a rent when they rent, or when it can only be one", () => {
  expect(isRented(amount(1450, null), "rent")).toBe(true);
  expect(isRented(amount(1450, 38), null)).toBe(true);
  expect(isRented(amount(1450, null), null)).toBe(false);
  expect(isRented(amount(420_000, 58), "buy")).toBe(false);
});
