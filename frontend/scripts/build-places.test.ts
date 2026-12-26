import { describe, expect, it } from "vitest";
import { areaOf, placesOf } from "./build-places.mjs";

const at = (id: string, tags: object, coordinates: unknown = [2.35, 48.85]) =>
  JSON.stringify({ type: "Feature", id, geometry: { coordinates }, properties: tags });
const SQUARE = [[2.3, 48.8], [2.3, 48.81], [2.32, 48.81], [2.32, 48.8], [2.3, 48.8]];

describe("placesOf", () => {
  it("sorts places by type, the same one in several when needed", async () => {
    const places = await placesOf([
      at("n1", { amenity: "school", name: "Jules Ferry", "ref:UAI": "0920001A" }),
      at("n2", { shop: "bakery" }),
      at("n3", { leisure: "sports_centre", sport: "swimming;padel", name: "Centre" }),
      at("n4", { amenity: "bench" }),
    ]);
    expect(places.school).toEqual([[48.85, 2.35, "Jules Ferry", "0920001A"]]);
    expect(places.bakery).toEqual([[48.85, 2.35, null]]);
    expect(places.padel).toEqual([[48.85, 2.35, "Centre"]]);
    expect(places.pool).toEqual(places.padel);
    // The sport is only used to filter this type.
    expect(places.sport).toEqual([[48.85, 2.35, "Centre", "swimming;padel"]]);
    expect(places.market).toEqual([]);
    expect(places).not.toHaveProperty("education");
  });

  it("puts a building or a park at its centre", async () => {
    const tags = { leisure: "park", name: "Parc" };
    const { parks } = await placesOf([at("a3", tags, [[SQUARE]])]);
    expect(parks).toEqual([[48.805, 2.31, "Parc"]]);
  });

  it("counts once a closed way, exported as a line then as an area", async () => {
    const tags = { leisure: "park", name: "Parc" };
    const { parks } = await placesOf([
      at("w10", tags, SQUARE),
      at("a20", tags, [[SQUARE]]),
      // The relation 10, and the node 10.
      at("a21", tags, [[SQUARE]]),
      at("n10", tags),
    ]);
    expect(parks).toHaveLength(3);
  });
});

describe("areaOf", () => {
  it("reads the outline of the region", () => {
    const poly = "ile-de-france\n1\n   1.4E+00   4.8E+01\n   3.5   48.1\n   2.5   49.2\nEND\nEND\n";
    expect(areaOf(poly)).toEqual([[1.4, 48], [3.5, 48.1], [2.5, 49.2], [1.4, 48]]);
  });

  it("refuses an outline in several pieces", () => {
    expect(() => areaOf("x\n1\n 1 2\nEND\n!2\n 1 2\nEND\nEND\n")).toThrow(/pieces/);
  });
});
