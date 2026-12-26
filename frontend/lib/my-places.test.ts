import { describe, expect, it } from "vitest";
import type { HousingMarker } from "./housing";
import { NO_DETAILS } from "./housing-details";
import {
  missingTrips,
  myPlaceLabel,
  placeKey,
  tripsToKeep,
  type MyPlace,
  type PlaceTrips,
} from "./my-places";

const place = (id: string, over: Partial<MyPlace> = {}): MyPlace => ({
  id,
  name: "Piscine",
  address: `${id} rue du Bassin`,
  lat: 48.9,
  lon: 2.3 + id.charCodeAt(0) / 1000,
  ...over,
});
const POOL = place("p");
const CLUB = place("q", { name: "Club" });

const housing = (id: string | undefined, placeTrips: PlaceTrips = {}): HousingMarker => ({
  id,
  lat: 48.9,
  lon: 2.4,
  inZone: true,
  resolvedAddress: `Logement ${id}`,
  timeToWork1Minutes: 10,
  timeToWork2Minutes: 20,
  itineraries: [null, null],
  details: NO_DETAILS,
  isNew: false,
  placeTrips,
});

describe("myPlaceLabel", () => {
  it("gives the time, and how", () => {
    const by = (mode: "walk" | "transit") =>
      myPlaceLabel(POOL, housing("a", { [placeKey(POOL)]: { minutes: 12, mode } }));
    expect(by("walk")).toBe("Piscine : 12 min à pied");
    expect(by("transit")).toBe("Piscine : 12 min en transports");
  });

  it("gives the distance until the time is known, and when there is no route", () => {
    const near = { ...housing("a"), lat: POOL.lat + 0.0055, lon: POOL.lon };
    expect(myPlaceLabel(POOL, near)).toBe("Piscine à 610 m");
    expect(myPlaceLabel(POOL, { ...near, placeTrips: { [placeKey(POOL)]: null } })).toBe(
      "Piscine à 610 m"
    );
  });

  it("forgets the time to a former address, not when only the name changed", () => {
    const h = housing("a", { [placeKey(POOL)]: { minutes: 12, mode: "walk" } });
    expect(myPlaceLabel({ ...POOL, name: "Bassin" }, h)).toBe("Bassin : 12 min à pied");
    expect(myPlaceLabel({ ...POOL, lat: 48.8 }, h)).toMatch(/^Piscine à \d/);
  });
});

describe("missingTrips", () => {
  const ids = (batches: ReturnType<typeof missingTrips>) =>
    batches.map(({ homes, places }) => [
      homes.map((h) => h.id).join(""),
      places.map((p) => p.id).join(""),
    ]);

  it("asks for what is not known yet, and not again when there is no route", () => {
    const known = { [placeKey(POOL)]: null };
    expect(ids(missingTrips([housing("a"), housing("b")], [POOL, CLUB], new Set()))).toEqual([
      ["ab", "pq"],
    ]);
    expect(
      ids(missingTrips([housing("a", known), housing("b"), housing("c", known)], [POOL, CLUB], new Set()))
    ).toEqual([
      ["ac", "q"],
      ["b", "pq"],
    ]);
    expect(missingTrips([housing("a", known)], [POOL], new Set())).toEqual([]);
    expect(missingTrips([housing("a")], [], new Set())).toEqual([]);
  });

  it("does not ask twice, even when the first answer failed", () => {
    const asked = new Set<string>();
    expect(missingTrips([housing("a")], [POOL], asked)).toHaveLength(1);
    expect(missingTrips([housing("a")], [POOL], asked)).toEqual([]);
    expect(ids(missingTrips([housing("a")], [POOL, CLUB], asked))).toEqual([["a", "q"]]);
  });

  it("stays within what the server accepts at once", () => {
    const homes = Array.from({ length: 9 }, (_, i) => housing(`${i}`));
    const places = ["a", "b", "c", "d", "e"].map((id) => place(id));
    const batches = missingTrips(homes, places, new Set());
    expect(batches.map((b) => b.homes.length)).toEqual([4, 4, 1]);
    for (const batch of batches) expect(batch.homes.length * batch.places.length).toBeLessThan(21);
  });

  it("leaves out housings that are not saved, and counts one address once", () => {
    expect(missingTrips([housing(undefined)], [POOL], new Set())).toEqual([]);
    const same = { ...CLUB, lat: POOL.lat, lon: POOL.lon };
    expect(missingTrips([housing("a")], [POOL, same], new Set())[0].places).toHaveLength(1);
  });
});

describe("tripsToKeep", () => {
  it("adds the new times, and drops those to places that are gone", () => {
    const h = housing("a", {
      "1,2": { minutes: 5, mode: "walk" },
      [placeKey(POOL)]: { minutes: 12, mode: "walk" },
    });
    expect(tripsToKeep(h, [POOL, CLUB], { [placeKey(CLUB)]: null })).toEqual({
      [placeKey(POOL)]: { minutes: 12, mode: "walk" },
      [placeKey(CLUB)]: null,
    });
  });
});
