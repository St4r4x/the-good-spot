import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countLabels, energyLabels, labelsOfSize, mostCommonLabel, type EnergyLabel } from "./energy";

const HOME = { lat: 48.85, lon: 2.25, resolvedAddress: "7 Rue du Lac, 92999 Ville-sur-Lac, France" };
const found = (over: object = {}, [lon, lat] = [2.2501, 48.85]) => ({
  features: [
    { geometry: { coordinates: [lon, lat] }, properties: { id: "92999_0001_00007", type: "housenumber", ...over } },
  ],
});
const row = (over: object = {}) => ({
  type_batiment: "appartement",
  etiquette_dpe: "D",
  surface_habitable_logement: 57.9,
  numero_etage_appartement: 5,
  date_etablissement_dpe: "2021-08-12",
  cout_total_5_usages: 1262.4,
  ...over,
});

let address: object;
let rows: object[];
let asked: URL[];

beforeEach(() => {
  address = found();
  rows = [row()];
  asked = [];
  vi.stubGlobal("fetch", async (input: string) => {
    const url = new URL(input);
    asked.push(url);
    return Response.json(url.hostname === "data.geopf.fr" ? address : { total: rows.length, results: rows });
  });
});
afterEach(() => vi.unstubAllGlobals());

const label = (over: Partial<EnergyLabel> = {}): EnergyLabel => ({
  letter: "D",
  surface: 57.9,
  floor: 5,
  date: "2021-08",
  yearlyCost: 1260,
  ...over,
});

describe("energyLabels", () => {
  it("gives the labels known at an address", async () => {
    expect(await energyLabels(HOME)).toEqual([label()]);
    expect(asked[0].searchParams.get("q")).toBe(HOME.resolvedAddress);
    expect(asked[1].searchParams.get("identifiant_ban_eq")).toBe("92999_0001_00007");
  });

  it("leaves out what is not about a flat, and floors that were not filled in", async () => {
    rows = [
      row({ type_batiment: "immeuble" }),
      row({ surface_habitable_logement: undefined }),
      row({ numero_etage_appartement: 0, cout_total_5_usages: undefined }),
    ];
    expect(await energyLabels(HOME)).toEqual([label({ floor: null, yearlyCost: null })]);
  });

  it("does not take a street, or another address, for the housing", async () => {
    address = found({ type: "street" });
    expect(await energyLabels(HOME)).toBeNull();
    address = found({}, [2.26, 48.85]);
    expect(await energyLabels(HOME)).toBeNull();
    address = { features: [] };
    expect(await energyLabels(HOME)).toBeNull();
    expect(asked.every(({ hostname }) => hostname === "data.geopf.fr")).toBe(true);
  });

  it("asks nothing for an address without a number", async () => {
    expect(await energyLabels({ ...HOME, resolvedAddress: "Rue du Lac, 92999 Ville-sur-Lac, France" })).toBeNull();
    expect(asked).toEqual([]);
  });

  it("fails when a service does not answer", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    await expect(energyLabels(HOME)).rejects.toThrow("503");
  });
});

describe("labelsOfSize", () => {
  it("finds the flats of about the same surface, the nearest first", () => {
    const labels = [label({ surface: 59.4 }), label({ surface: 56.4 }), label({ surface: 58.2 }), label({ surface: 60 })];
    expect(labelsOfSize(labels, 58).map(({ surface }) => surface)).toEqual([58.2, 59.4]);
  });
});

describe("countLabels", () => {
  it("counts each letter", () => {
    expect(countLabels([label(), label({ letter: "C" }), label()])).toBe("1 C, 2 D");
  });
});

describe("mostCommonLabel", () => {
  const of = (letters: string) =>
    mostCommonLabel([...letters].map((letter) => label({ letter: letter as EnergyLabel["letter"] })));

  it("says which one most flats of the address have", () => {
    expect(of("DCDE")).toBe("Étiquette énergie la plus courante ici : D");
    expect(of("EDDE")).toBe("Étiquettes énergie les plus courantes ici : D et E");
  });

  it("does not make a rule of a single one, nor of as many of each", () => {
    expect(of("D")).toBe("Seule étiquette énergie connue ici : D");
    expect(of("CDE")).toBeNull();
    expect(of("")).toBeNull();
  });
});
