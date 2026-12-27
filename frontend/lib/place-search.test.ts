import * as turf from "@turf/turf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchPlaces, stationsOf } from "./place-search";
import type { TownArea } from "./town";
import type { Transit } from "./transit";

const AREA: TownArea = {
  town: { code: "92999", name: "Ville-sur-Lac", lat: 48.85, lon: 2.25 },
  outline: turf.bboxPolygon([2.24, 48.84, 2.26, 48.86]),
};
const line = (name: string, mode: "metro" | "rer") => ({ name, mode, color: "#000000", paths: [] });
const TRANSIT: Transit = {
  lines: [line("4", "metro"), line("B", "rer")],
  stations: [
    { name: "Mairie du Lac", lat: 48.858, lon: 2.25, lines: [0, 1] },
    { name: "Port", lat: 48.851, lon: 2.25, lines: [0] },
    // Just outside, then much further.
    { name: "Porte du Lac", lat: 48.864, lon: 2.25, lines: [0] },
    { name: "Mairie du Vieux Port", lat: 48.95, lon: 2.25, lines: [1] },
  ],
};

const address = (type: string, name: string, over: object = {}) => ({
  geometry: { coordinates: [2.251, 48.851] },
  properties: { type, name, postcode: "92990", city: "Ville-sur-Lac", citycode: "92999", score: 0.8, ...over },
});
const poi = (toponym: string, category: string, over: object = {}) => ({
  geometry: { coordinates: [2.252, 48.852] },
  properties: { toponym, category: [category], city: ["Ville-sur-Lac"], citycode: ["92999"], score: 0.8, ...over },
});

// What each list answers, in the town then anywhere.
let addresses: object[][];
let pois: object[][];
let towns: object[][];
let asked: Record<string, string>[];
beforeEach(() => {
  addresses = [[], []];
  pois = [[], []];
  towns = [[], []];
  asked = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const params = Object.fromEntries(new URL(url).searchParams);
    asked.push(params);
    const lists = params.index === "poi" ? pois : params.type ? towns : addresses;
    return Response.json({ features: lists["citycode" in params ? 0 : 1] });
  });
});
afterEach(() => vi.unstubAllGlobals());

const search = (query: string, area: TownArea | null = AREA) => searchPlaces(query, area, TRANSIT);
const names = async (query: string, area?: TownArea | null) =>
  (await search(query, area)).map(({ name }) => name);

describe("searchPlaces", () => {
  it("finds an address with its number, exact", async () => {
    addresses[0] = [address("housenumber", "7 Rue du Lac")];
    expect(await search("7 rue du l")).toEqual([
      {
        kind: "exact",
        name: "7 Rue du Lac",
        detail: "92990 Ville-sur-Lac",
        place: {
          address: "7 Rue du Lac, 92990 Ville-sur-Lac, France",
          lat: 48.851,
          lon: 2.251,
          townCode: "92999",
          meters: null,
        },
      },
    ]);
    // Only the addresses have a number.
    expect(asked).toEqual([
      {
        q: "7 rue du l",
        index: "address",
        limit: "6",
        citycode: "92999",
        lat: "48.85",
        lon: "2.25",
        autocomplete: "1",
      },
    ]);
  });

  it("never takes a street for an address", async () => {
    addresses[0] = [address("street", "Rue du Lac")];
    expect(await search("12 rue du lac")).toMatchObject([
      { kind: "street", name: "Rue du Lac", detail: "92990 Ville-sur-Lac, sans ce numéro", meters: 200 },
    ]);
    expect(await search("rue du lac")).toMatchObject([{ detail: "92990 Ville-sur-Lac" }]);
    // What only looks like it helps when nothing else does.
    addresses[0] = [address("street", "Rue du Lac"), address("street", "Rue du Bac")];
    expect(await names("rue du lca")).toEqual(["Rue du Lac", "Rue du Bac"]);
    expect(await names("rue du bac")).toEqual(["Rue du Bac"]);
  });

  it("finds stations from their lines, those just outside too", async () => {
    expect(await search("metro porte")).toEqual([
      { kind: "station", name: "Porte du Lac", detail: "Métro 4", lat: 48.864, lon: 2.25, meters: 300, from: "Porte du Lac (métro)" },
    ]);
    expect(await names("métro")).toEqual(["Port", "Mairie du Lac", "Porte du Lac"]);
    expect(await names("RER B")).toEqual(["Mairie du Lac"]);
    expect(asked).toEqual([]);
  });

  it("finds schools and other places, and leaves out what has not that name", async () => {
    pois[0] = [
      poi("École Maternelle du Port", "enseignement primaire"),
      poi("Parc du Port", "quartier", { score: 0.7 }),
      poi("Église du Port", "culte chrétien", { score: 0.6 }),
      poi("Parking du Port", "parking"),
      poi("Port", "administratif", { city: undefined }),
      poi("Gare du Port", "gare voyageurs uniquement"),
      poi("Borne de rechargement électrique", "service dédié aux véhicules"),
      poi("Lycée du Bois", "lycée"),
    ];
    addresses[0] = [
      address("street", "Rue du Port", { score: 0.75 }),
      address("street", "Rue du Bois", { score: 0.37 }),
      address("municipality", "Ville-sur-Lac"),
    ];
    expect((await search("port")).map((found) => [found.name, found.kind, "meters" in found && found.meters])).toEqual([
      ["Port", "station", 300],
      ["Porte du Lac", "station", 300],
      ["École Maternelle du Port", "school", 100],
      ["Rue du Port", "street", 200],
      ["Parc du Port", "place", 500],
      ["Église du Port", "place", 200],
    ]);
    // By what it is, whatever its name is.
    addresses[0] = [];
    pois[0] = [poi("Aquapol", "piscine"), poi("Aquapol", "piscine")];
    expect(await names("piscine")).toEqual(["Aquapol"]);
  });

  it("looks everywhere when nothing has that name in the town", async () => {
    addresses[1] = [
      address("street", "Rue du Vieux"),
      address("municipality", "Vieux", { city: "Vieux", citycode: "92998", postcode: "92998", score: 0.7 }),
    ];
    expect(await search("vieux")).toMatchObject([
      { kind: "town", name: "Vieux", detail: "Ville, 92998", town: { code: "92998", lat: 48.851 } },
      { kind: "station" },
      { kind: "street" },
    ]);
    expect(await names("gare du vieux")).toEqual(["Mairie du Vieux Port"]);
  });

  it("offers the whole town again, or another one by its full name", async () => {
    addresses[0] = [address("street", "Rue de Vieux")];
    towns[1] = [address("municipality", "Vieux", { city: "Vieux", citycode: "92998" })];
    expect((await search("ville-sur"))[0]).toMatchObject({
      kind: "town",
      detail: "Toute la ville",
      town: AREA.town,
    });
    expect((await search("vieux")).map(({ name, detail }) => `${name} : ${detail}`)).toEqual([
      "Vieux : Autre ville",
      "Rue de Vieux : 92990 Ville-sur-Lac",
    ]);
    // It is not the one that is looked for yet.
    expect(await names("vieu")).toEqual(["Rue de Vieux"]);
    asked = [];
    await search("rue de vieux");
    expect(asked).toHaveLength(1);
  });

  it("looks everywhere at once without a town", async () => {
    addresses[1] = [address("street", "Rue du Lac")];
    expect(await names("rue du lac", null)).toEqual(["Rue du Lac"]);
    expect(asked).toHaveLength(1);
  });

  it("prefers what is not at the other end of the country", async () => {
    const far = { ...address("street", "Rue du Lac", { score: 0.9 }), geometry: { coordinates: [0.48, 44.85] } };
    addresses[1] = [far, address("street", "Rue du Lac", { postcode: "92998" })];
    expect((await search("rue du lac", null)).map(({ detail }) => detail)).toEqual(["92998 Ville-sur-Lac"]);
    addresses[1] = [far];
    expect(await names("rue du lac", null)).toEqual(["Rue du Lac"]);
  });

  it("does not ask for a few letters", async () => {
    expect(await search(" ru ")).toEqual([]);
    expect(asked).toEqual([]);
  });
});

it("knows the stations of a town, the nearest to its centre first", () => {
  expect(stationsOf(AREA, TRANSIT).map(({ name, detail }) => `${name} : ${detail}`)).toEqual([
    "Port : Métro 4",
    "Mairie du Lac : Métro 4 · RER B",
    "Porte du Lac : Métro 4",
  ]);
  expect(stationsOf({ ...AREA, outline: null }, TRANSIT)).toHaveLength(3);
});
