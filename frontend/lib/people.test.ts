import { describe, expect, it } from "vitest";
import { peopleOf, shortAddress } from "./people";

describe("peopleOf", () => {
  it("uses first names when given", () => {
    const [lea, karim] = peopleOf({ name1: " Léa ", name2: "karim" });
    expect(lea).toEqual({ label: "Léa", inSentence: "Léa", initial: "L" });
    expect(karim.initial).toBe("K");
  });

  it("falls back to numbered places", () => {
    expect(peopleOf({ name2: "Karim" }).map((p) => p.label)).toEqual(["Lieu 1", "Karim"]);
    expect(peopleOf({})[1]).toEqual({ label: "Lieu 2", inSentence: "le lieu 2", initial: "2" });
  });

  it("never gives both people the same badge", () => {
    expect(peopleOf({ name1: "Léa", name2: "Louis" }).map((p) => p.initial)).toEqual(["1", "2"]);
  });
});

it("shortens an address to its street", () => {
  expect(shortAddress("10 Rue de Rivoli, 75001 Paris, France")).toBe("10 Rue de Rivoli");
  expect(shortAddress("Opéra")).toBe("Opéra");
});
