import { describe, expect, it } from "vitest";
import { addPlaces, rowsWithin, typeOf } from "./overture.mjs";

const SPORT = "sports_and_recreation";
const place = (name: string | null, over: object = {}) => ({
  name,
  categories: [SPORT, "sport_or_fitness_facility", "gym"],
  confidence: 0.95,
  status: null,
  source: "meta",
  lat: 48.85,
  lon: 2.35,
  ...over,
});
const padel = (name: string, over: object = {}) =>
  place(name, { categories: [SPORT, "sport_league"], ...over });
const pool = (name: string, over: object = {}) =>
  place(name, { categories: [SPORT, "swimming_pool"], ...over });

describe("typeOf", () => {
  it("recognises padel by name, whatever the sport it is filed under", () => {
    for (const name of ["4PADEL Ville", "UrbanPadel - Porte", "Tennis & Padel Club", "Padelistes"]) {
      expect(typeOf(padel(name)), name).toBe("padel");
    }
    expect(typeOf(padel("Ace Padel", { categories: [] }))).toBe("padel");
    expect(typeOf(place("Basic Padel Fitness"))).toBe("padel");
  });

  it("leaves out those who sell, or are only called that", () => {
    const filed = (name: string, ...categories: string[]) => typeOf(padel(name, { categories }));
    expect(filed("Pompes Funèbres Alain Padel", "services_and_business", "funeral_service")).toBeNull();
    expect(filed("Padel-Point", "shopping", "sporting_goods_store")).toBeNull();
    expect(typeOf(padel("La Padella"))).toBeNull();
    expect(typeOf(padel("Padelora"))).toBeNull();
  });

  it("takes a gym for what its name says, not a sports hall or a club", () => {
    for (const name of ["Basic-Fit", "Fitness Park", "L'Orange Bleue", "KeepCool", "CrossFit Ville"]) {
      expect(typeOf(place(name)), name).toBe("gym");
    }
    for (const name of ["Gymnase Jean Zay", "Montigny-Gym", "Fitness Gymnastique", "FitnessBoutique", "Judo Club", null]) {
      expect(typeOf(place(name)), `${name}`).toBeNull();
    }
    // The list of a brand itself.
    expect(typeOf(place("Le Club", { source: "AllThePlaces" }))).toBe("gym");
    expect(typeOf(place("Fitness Park", { categories: [SPORT, "yoga_studio"] }))).toBeNull();
  });

  it("takes a pool, not a swimming club or a builder of pools", () => {
    for (const name of ["Piscine du Parc", "Centre aquatique", "Aqualude", "Stade nautique"]) {
      expect(typeOf(pool(name)), name).toBe("pool");
    }
    for (const name of ["Ville Natation", "Piscinelle", "Piscines et Bains", "Club Aqua", "Aquabike", "AS Ville Aquatique", "Spa Piscine"]) {
      expect(typeOf(pool(name)), name).toBeNull();
    }
  });

  it("only takes places that are open, sure, and under a licence without conditions", () => {
    expect(typeOf(padel("Padel", { status: "open" }))).toBe("padel");
    expect(typeOf(padel("Padel", { status: "permanently_closed" }))).toBeNull();
    expect(typeOf(padel("Padel", { confidence: 0.77 }))).toBeNull();
    expect(typeOf(padel("Padel", { source: "Foursquare" }))).toBeNull();
  });
});

describe("rowsWithin", () => {
  it("keeps the parts of a file that reach the box, with the position of their rows", () => {
    const part = (rows: number, [xmin, ymin, xmax, ymax]: number[]) => ({
      num_rows: BigInt(rows),
      columns: Object.entries({ xmin, ymin, xmax, ymax }).map(([name, value]) => ({
        meta_data: {
          path_in_schema: ["bbox", name],
          statistics: { min_value: value, max_value: value },
        },
      })),
    });
    const metadata = { row_groups: [part(10, [0, 40, 1, 41]), part(20, [2, 48, 3, 49]), part(5, [2, 50, 3, 51])] };
    expect(rowsWithin(metadata, [1.4, 48.1, 3.6, 49.3])).toEqual([{ rowStart: 10, rowEnd: 30 }]);
  });
});

describe("addPlaces", () => {
  // Around 111 m for each 0.001.
  const north = (meters: number) => 48.85 + meters / 111_320;
  const known = (over = {}) => ({ padel: [], gym: [], pool: [], sport: [], market: [], ...over });

  it("adds what is missing, with its sport among all sports", () => {
    const files = known({ market: [[48, 2, "Marché"]], sport: [[48, 2, "Stade", "tennis"]] });
    const added = addPlaces(files, [
      padel("Padel Nord", { lat: north(1000), lon: 2.3512345 }),
      pool("Piscine du Parc"),
      place("Basic-Fit"),
      place("Gymnase Jean Zay"),
    ]);
    expect(added.padel).toEqual([[48.85898, 2.35123, "Padel Nord"]]);
    expect(added.pool).toEqual([[48.85, 2.35, "Piscine du Parc"]]);
    expect(added.gym).toEqual([[48.85, 2.35, "Basic-Fit"]]);
    expect(added.sport).toEqual([
      [48, 2, "Stade", "tennis"],
      [48.85898, 2.35123, "Padel Nord", "padel"],
      [48.85, 2.35, "Piscine du Parc", "swimming"],
    ]);
    expect(added.market).toBe(files.market);
    // What was given is left as it was.
    expect(files.padel).toEqual([]);
  });

  it("does not add a place that is known, even without a name", () => {
    const files = known({ padel: [[48.85, 2.35, null]] });
    expect(addPlaces(files, [padel("Padel", { lat: north(190) })]).padel).toHaveLength(1);
    expect(addPlaces(files, [padel("Padel", { lat: north(210) })]).padel).toHaveLength(2);
    // Only its own type counts.
    expect(addPlaces(files, [pool("Piscine")]).pool).toHaveLength(1);
  });

  it("recognises the same name further away, as addresses are approximate", () => {
    const files = known({ padel: [[48.85, 2.35, "2V2 Padel"]] });
    const add = (name: string, meters: number) =>
      addPlaces(files, [padel(name, { lat: north(meters) })]).padel.length - 1;
    expect(add("2v2 Padel Club", 800)).toBe(0);
    expect(add("2v2 Padel Club", 1100)).toBe(1);
    expect(add("Urban Padel", 800)).toBe(1);
  });

  it("adds once a place that comes twice, the surest one", () => {
    const { padel: found } = addPlaces(known(), [
      padel("Tennis Padel", { confidence: 0.85, lat: north(100) }),
      padel("Tennis Padel Club", { confidence: 0.99 }),
    ]);
    expect(found).toEqual([[48.85, 2.35, "Tennis Padel Club"]]);
  });
});
