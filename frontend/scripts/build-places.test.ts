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

  it("names a padel court after the club around it", async () => {
    const around = (id: string, tags: object, size: number) => {
      const [[lon, lat], end] = [[2.3, 48.8], size];
      const ring = [[lon, lat], [lon, lat + end], [lon + end, lat + end], [lon + end, lat], [lon, lat]];
      return JSON.stringify({
        type: "Feature",
        id,
        geometry: { type: "MultiPolygon", coordinates: [[ring]] },
        properties: tags,
      });
    };
    const court = { leisure: "pitch", sport: "padel" };
    const files = await placesOf([
      at("n1", court, [2.301, 48.801]),
      at("n2", { ...court, name: "Court 1" }, [2.302, 48.801]),
      at("n3", court, [2.309, 48.801]),
      at("n4", court, [2.5, 48.801]),
      at("n5", { leisure: "pitch", sport: "tennis" }, [2.303, 48.801]),
      around("a2", { leisure: "park", name: "Grand parc" }, 0.01),
      around("a4", { leisure: "sports_centre", name: "Club du Lac", phone: "0102030405" }, 0.005),
      around("a6", { leisure: "sports_centre" }, 0.004),
      around("a8", { leisure: "garden", name: "Jardin" }, 0.004),
    ]);
    expect(files.padel).toEqual([
      [48.801, 2.301, "Club du Lac"],
      [48.801, 2.302, "Court 1"],
      [48.801, 2.309, "Grand parc"],
      [48.801, 2.5, null],
    ]);
    // The same place there, or the map would show it twice.
    expect(files.sport).toContainEqual([48.801, 2.301, "Club du Lac", "padel"]);
    expect(files.sport).toContainEqual([48.801, 2.303, null, "tennis"]);
    expect(files["details-padel"]).toEqual({ "48.801,2.301": { phone: "01 02 03 04 05" } });
  });
});

describe("placesOf, for the popups", () => {
  it("puts apart what a popup shows, by position", async () => {
    const files = await placesOf([
      at("n1", {
        shop: "bakery",
        name: "Pain",
        opening_hours: "Mo-Su 07:00-20:00",
        "contact:phone": "+33 1 02 03 04 05",
        website: "pain.example",
        "addr:housenumber": "3",
        "addr:street": "Rue du Lac",
      }),
      at("n2", { shop: "bakery", name: "Autre", phone: "0102030406" }, [2.36, 48.85]),
      at("n3", { shop: "bakery", name: "Rien", "addr:housenumber": "5" }, [2.37, 48.85]),
    ]);
    expect(files.bakery).toEqual([
      [48.85, 2.35, "Pain"],
      [48.85, 2.36, "Autre"],
      [48.85, 2.37, "Rien"],
    ]);
    expect(files["details-bakery"]).toEqual({
      "48.85,2.35": {
        hours: [["Tous les jours", expect.stringMatching(/^7.h.–.20.h$/)]],
        phone: "01 02 03 04 05",
        web: "https://pain.example/",
        address: "3 Rue du Lac",
      },
      "48.85,2.36": { phone: "01 02 03 04 06" },
    });
  });

  it("keeps the sport and the code of a school in the main file", async () => {
    const files = await placesOf([
      at("n1", { leisure: "pitch", sport: "tennis", phone: "0102030405" }),
      at("n2", { amenity: "school", name: "Lac", "ref:UAI": "0920001A", phone: "0102030405" }),
      at("n3", { public_transport: "platform", name: "Lac", phone: "0102030405" }),
    ]);
    expect(files.sport).toEqual([[48.85, 2.35, null, "tennis"]]);
    expect(files["details-sport"]).toEqual({ "48.85,2.35": { phone: "01 02 03 04 05" } });
    // Schools have their own sheet, and there is nothing to say of a bus stop.
    expect(files.school).toEqual([[48.85, 2.35, "Lac", "0920001A"]]);
    expect(files).not.toHaveProperty("details-school");
    expect(files).not.toHaveProperty("details-public_transport");
  });

  it("says nothing of two places of one type at the same point", async () => {
    const files = await placesOf([
      at("n1", { shop: "bakery", name: "Pain", phone: "0102030405" }),
      at("n2", { shop: "bakery", name: "Autre" }),
    ]);
    expect(files["details-bakery"]).toEqual({});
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
