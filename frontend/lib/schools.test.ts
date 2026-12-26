import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadPlacesFile } from "./places";
import { parseAddress, schoolFacts, schoolSheet, schoolsOf, type School } from "./schools";

vi.mock("./places", () => ({ loadPlacesFile: vi.fn() }));

const school = (name: string, type: string, lat: number, over: Partial<School> = {}): School => ({
  name,
  type,
  lat,
  lon: 2.25,
  address: "1 rue du Lac",
  town: "Ville-sur-Lac",
  ...over,
});
const square = (south: number, north: number) => [
  [[[2.24, south], [2.26, south], [2.26, north], [2.24, north], [2.24, south]]],
];
const area = (level: string, schools: string[], south: number, north: number, over: object = {}) => ({
  level,
  schools,
  town: "Ville-sur-Lac",
  year: "2026-2027",
  polygons: square(south, north),
  ...over,
});

let files: Record<string, unknown>;

beforeEach(() => {
  files = {
    "schools-92": {
      M1: school("Maternelle du Lac", "École maternelle publique", 48.81),
      M2: school("Maternelle du Parc", "École maternelle publique", 48.86),
      P1: school("École primaire du Bourg", "École primaire publique", 48.83, { town: "Bourg" }),
      P2: school("École privée", "École primaire privée sous contrat", 48.8301, { town: "Bourg" }),
      E1: school("Élémentaire A", "École élémentaire publique", 48.812),
      E2: school("Élémentaire B", "École élémentaire publique", 48.811),
      C1: school("Collège du Lac", "Collège public", 48.82),
      C2: school("Collège du Parc", "Collège public", 48.84),
      C3: school("Collège du Bourg", "Collège public", 48.85, { town: "Bourg" }),
    },
    "sectors-92": {
      colleges: {
        "ville sur lac": {
          "rue lac": "C1",
          "avenue parc": [["C1", 1, 40, "PI"], ["C2", 41, 9999, "I"], ["C1", 42, 9999, "P"]],
        },
        bourg: { "": "C2" },
      },
      primary: [
        area("maternelle", ["M1"], 48.8, 48.82),
        area("maternelle", ["M2"], 48.821, 48.9),
        area("elementaire", ["E1", "E2"], 48.8, 48.82),
        area("elementaire", [], 48.83, 48.9, { name: "Les Tilleuls" }),
      ],
    },
  };
  vi.mocked(loadPlacesFile).mockImplementation(async (name) => {
    if (!files[name]) throw new Error(name);
    return files[name];
  });
});

describe("parseAddress", () => {
  it("reads the parts that tell the school", () => {
    const parts = { number: 3, street: "Rue Cler", town: "paris 7", department: "75" };
    expect(parseAddress("3 Rue Cler, 75007 Paris, France")).toEqual(parts);
    expect(parseAddress("3 Rue Cler 75007 Paris")).toEqual(parts);
    expect(parseAddress("Mairie, 3 bis Rue Cler, 75007 Paris, France")).toEqual(parts);
    expect(parseAddress("Place du 8 Mai 1945, 75116 Paris")).toEqual({
      number: null,
      street: "Place du 8 Mai 1945",
      town: "paris 16",
      department: "75",
    });
    expect(parseAddress("12B Rue du Lac (Nord), 92999 Ville-sur-Lac")).toEqual({
      number: 12,
      street: "Rue du Lac",
      town: "ville sur lac",
      department: "92",
    });
  });

  it("does not guess from a town alone", () => {
    expect(parseAddress("75004 Paris, France")).toBeNull();
    expect(parseAddress("Rue de Rivoli, Paris")).toBeNull();
  });
});

describe("schoolsOf", () => {
  const home = (resolvedAddress: string, lat = 48.81) => ({ lat, lon: 2.25, resolvedAddress });
  const find = async (address: string, lat?: number) => {
    const found = await schoolsOf(home(address, lat));
    return Object.fromEntries(
      Object.entries(found ?? {}).map(([level, { kind, schools }]) => [
        level,
        [kind, ...schools.map(({ id }) => id)],
      ])
    );
  };

  it("finds the schools of an address, the nearest first", async () => {
    expect(await find("7 Rue du Lac, 92999 Ville-sur-Lac, France")).toEqual({
      maternelle: ["sector", "M1"],
      elementaire: ["sector", "E2", "E1"],
      college: ["sector", "C1"],
    });
    const found = await schoolsOf(home("7 Rue du Lac, 92999 Ville-sur-Lac"));
    expect(found!.maternelle).toMatchObject({ year: "2026-2027", schools: [{ id: "M1", meters: 0 }] });
  });

  it("reads the number when a street is shared between two collèges", async () => {
    const college = async (address: string) =>
      (await find(`${address} Avenue du Parc, 92999 Ville-sur-Lac`)).college;
    expect(await college("12")).toEqual(["sector", "C1"]);
    expect(await college("43")).toEqual(["sector", "C2"]);
    expect(await college("44")).toEqual(["sector", "C1"]);
    // Without a number, any of them.
    expect(await college("")).toEqual(["sector", "C1", "C2"]);
  });

  it("accepts a point in the street, just outside of the areas", async () => {
    expect((await find("7 Rue du Lac, 92999 Ville-sur-Lac", 48.8203)).maternelle).toEqual(["sector", "M1"]);
  });

  it("says when the town does not tell which school a sector is for", async () => {
    const found = await schoolsOf(home("7 Rue du Lac, 92999 Ville-sur-Lac", 48.85));
    expect(found!.elementaire).toMatchObject({
      kind: "nearest",
      schools: [{ id: "E1" }],
      name: "Les Tilleuls",
      year: "2026-2027",
    });
  });

  it("gives the nearest public school of the town without its areas", async () => {
    expect(await find("7 Rue du Lac, 92998 Bourg", 48.83)).toEqual({
      maternelle: ["nearest", "P1"],
      elementaire: ["nearest", "P1"],
      college: ["sector", "C2"],
    });
    expect((await find("7 Rue Inconnue, 92999 Ville-sur-Lac")).college).toEqual(["nearest", "C1"]);
    expect(await find("7 Rue du Lac, 92997 Ailleurs")).toEqual({
      maternelle: ["nearest"],
      elementaire: ["nearest"],
      college: ["nearest"],
    });
  });

  it("knows nothing outside of the region, nor about an address without a street", async () => {
    expect(await schoolsOf(home("7 Rue du Lac, 69001 Lyon"))).toBeNull();
    expect(await schoolsOf(home("92999 Ville-sur-Lac"))).toBeNull();
  });
});

describe("schoolSheet", () => {
  it("finds a school by its code", async () => {
    files["schools-75"] = { "0750001A": school("Lac", "Collège public", 48.8) };
    expect(await schoolSheet("0750001A")).toMatchObject({ id: "0750001A", name: "Lac" });
    expect(await schoolSheet("0759999Z")).toBeNull();
  });
});

describe("schoolFacts", () => {
  it("compares with what is expected, not with the others", () => {
    const facts = (over: Partial<School>) => schoolFacts(school("Lac", "Collège public", 48.8, over));
    const brevet = { exam: "Brevet", year: 2025, rate: 71 };
    expect(facts({ results: [{ ...brevet, added: -11 }] })).toEqual([
      "Brevet 2025 : 71 % de réussite, 11 points sous le résultat attendu pour ses élèves",
    ]);
    expect(facts({ results: [{ ...brevet, added: 1 }, { ...brevet, exam: "Bac", rate: 80, added: 0 }] })).toEqual([
      "Brevet 2025 : 71 % de réussite, 1 point au-dessus du résultat attendu pour ses élèves",
      "Bac 2025 : 80 % de réussite, le résultat attendu pour ses élèves",
    ]);
    expect(facts({ results: [brevet], priority: "REP+" })).toEqual([
      "Brevet 2025 : 71 % de réussite",
      "Éducation prioritaire (REP+)",
    ]);
    expect(schoolFacts(school("Lac", "x", 48.8, { classSizes: { maternelle: [25.8, 22.6] } }))).toEqual([
      "25,8 élèves par classe",
    ]);
  });

  it("only speaks of the level that is asked", () => {
    const both = school("Lac", "x", 48.8, { classSizes: { maternelle: [25, 22], elementaire: [23, 22] } });
    expect(schoolFacts(both, "elementaire")).toEqual(["23 élèves par classe"]);
    expect(schoolFacts(both)).toEqual(["25 élèves par classe en maternelle, 23 en élémentaire"]);
  });
});
