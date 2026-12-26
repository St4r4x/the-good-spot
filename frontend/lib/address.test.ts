import { describe, expect, it } from "vitest";
import { homeTitle, shortAddress, splitAddress } from "./address";

describe("shortAddress", () => {
  it("keeps the number and the street", () => {
    expect(shortAddress("10 Rue de Rivoli, 75001 Paris, France")).toBe("10 Rue de Rivoli");
    expect(shortAddress("Montrouge")).toBe("Montrouge");
  });
});

describe("splitAddress", () => {
  it("names the town, and the arrondissement in Paris", () => {
    const townOf = (address: string) => splitAddress(address).town;
    expect(townOf("40 Avenue de la République, 92120 Montrouge, France")).toBe("Montrouge");
    expect(townOf("10 Rue de Rivoli, 75001 Paris, France")).toBe("Paris 1er");
    expect(townOf("5 Rue Daguerre 75014 Paris")).toBe("Paris 14e");
    // Its postcode has another number.
    expect(townOf("20 Avenue Foch, 75116 Paris, France")).toBe("Paris 16e");
  });

  it("does not guess a town", () => {
    expect(splitAddress("Logement A")).toEqual({ street: "Logement A", town: null });
    expect(splitAddress("92120 Montrouge, France")).toEqual({ street: "92120 Montrouge", town: null });
  });
});

describe("homeTitle", () => {
  it("is what tells a housing from another", () => {
    expect(homeTitle("5 Rue Daguerre, 75014 Paris, France")).toBe("5 Rue Daguerre, Paris 14e");
    expect(homeTitle("Logement A")).toBe("Logement A");
  });
});
