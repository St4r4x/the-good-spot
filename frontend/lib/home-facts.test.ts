import { describe, expect, it } from "vitest";
import type { Aid } from "./aids";
import type { HousingMarker } from "./housing";
import {
  aidsFact,
  aroundFact,
  listingFact,
  placesFact,
  priceFact,
  rentFact,
  routeOf,
  schoolsFact,
  tripsFact,
} from "./home-facts";
import { NO_DETAILS } from "./housing-details";
import type { Itinerary, Ride } from "./itinerary";
import { peopleOf } from "./people";
import type { AreaPrices } from "./prices";
import type { HomeSchools, KnownSchool } from "./schools";

const plain = (text = "") => text.replace(/[\u00a0\u202f]/g, " ");
const PEOPLE = peopleOf({ name1: "Léa", name2: "Karim" });

const housing = (over: Partial<HousingMarker> = {}): HousingMarker => ({
  id: "h1",
  lat: 1,
  lon: 2,
  inZone: true,
  resolvedAddress: "7 Rue du Lac",
  timeToWork1Minutes: 10,
  timeToWork2Minutes: 20,
  itineraries: [null, null],
  details: NO_DETAILS,
  isNew: false,
  locationMeters: null,
  placeTrips: {},
  ...over,
});

const ride = (kind: Ride["kind"]): Ride => ({
  kind,
  line: "1",
  color: null,
  text_color: null,
  direction: null,
  from: "A",
  to: "B",
  minutes: 5,
  wait_minutes: 0,
});
const by = (...kinds: Ride["kind"][]): Itinerary => ({
  mode: "transit",
  transfers: kinds.length - 1,
  legs: kinds.map(ride),
});
const WALK: Itinerary = { mode: "walk", legs: [] };

describe("routeOf", () => {
  it("names each line in turn", () => {
    expect(routeOf(by("metro", "rer"))).toBe("métro 1 puis RER 1");
    expect(routeOf(WALK)).toBe("à pied");
    expect(routeOf({ mode: "transit", legs: [{ ...ride("bus"), line: null }] })).toBe("bus");
    expect(routeOf({ mode: "transit", legs: [] })).toBe("en transports");
  });
});

describe("tripsFact", () => {
  const fact = (...itineraries: HousingMarker["itineraries"]) =>
    tripsFact(housing({ itineraries }), PEOPLE);

  it("names what each person takes, and the changes", () => {
    expect(fact(by("metro", "rer", "metro"), by("tram"))).toEqual({
      value: "Métro et RER pour Léa, tram pour Karim",
      more: "Léa : 2 correspondances, Karim : direct",
    });
    expect(fact(by("rer"), WALK)).toEqual({ value: "RER pour Léa, à pied pour Karim", more: "Léa : direct" });
  });

  it("does not repeat the same thing for both", () => {
    expect(fact(by("bus"), by("bus"))).toEqual({ value: "Bus pour vous deux", more: "Direct pour vous deux" });
    expect(fact(by("bus", "metro"), by("metro", "tram")).more).toBe("1 correspondance chacun");
    expect(fact(WALK, WALK)).toEqual({ value: "À pied pour vous deux" });
  });

  it("only speaks of the trips it knows", () => {
    expect(fact(by("metro"), null).value).toBe("Métro pour Léa");
    expect(fact(null, null).value).toBe("Itinéraires pas encore cherchés");
    expect(tripsFact(housing({ timesOutdated: true, itineraries: [WALK, WALK] }), PEOPLE)).toEqual({
      value: "À recalculer avec vos nouveaux réglages",
    });
  });
});

describe("rentFact", () => {
  const fact = (price: number | null, surface: number | null, energy: string | null = null) => {
    const { value, ...rest } = rentFact({ ...NO_DETAILS, price, surface }, energy);
    return { value: plain(value), ...rest };
  };

  it("gives the rent by m², and what is known of the energy", () => {
    expect(fact(1450, 38, "Seule étiquette énergie connue ici : D")).toEqual({
      title: "Loyer",
      value: "38,2 €/m² par mois",
      more: "Seule étiquette énergie connue ici : D",
    });
    // Whatever it is: they said that it is a rent.
    expect(fact(30_000, 40).value).toBe("750 €/m² par mois");
  });

  it("asks for what is missing", () => {
    expect(fact(null, 38)).toEqual({ title: "Loyer", value: "Ajouter le loyer", isToDo: true });
    expect(fact(1450, null)).toEqual({ title: "Loyer", value: "Ajouter la surface", isToDo: true });
  });
});

describe("priceFact", () => {
  const AREA: AreaPrices = {
    from: "2024-07",
    until: "2026-06",
    trend: null,
    sizes: [0, 0, [1061, 1117, 1205, 12], 0, 0],
    offset: 20,
  };
  const fact = (price: number | null, surface: number | null, area: AreaPrices | null = AREA) => {
    const { value, more, isToDo } = priceFact(
      housing({ details: { ...NO_DETAILS, price, surface } }),
      area
    );
    return [plain(value), more && plain(more), isToDo ?? false];
  };

  it("compares the price with the sales around", () => {
    expect(fact(720_000, 58)).toEqual(["11 % au-dessus des ventes voisines", "12 410 €/m²", false]);
  });

  it("gives the price by m² when there is nothing to compare it with", () => {
    expect(fact(720_000, 58, null)).toEqual(["12 410 €/m²", undefined, false]);
    expect(fact(1_440_000, 116)).toEqual(["12 410 €/m²", "Trop peu de ventes voisines pour comparer", false]);
    expect(fact(950, 58)).toEqual(["16,4 €/m² par mois", undefined, false]);
  });

  it("waits for a better place when only the town is known", () => {
    const home = housing({ locationMeters: 1000, details: { ...NO_DETAILS, price: 720_000, surface: 58 } });
    const { value, more } = priceFact(home, null);
    expect([plain(value), more]).toEqual(["12 410 €/m²", "Comparé une fois le lieu plus précis"]);
  });

  it("asks for what is missing", () => {
    expect(fact(720_000, null)).toEqual(["Ajouter la surface", undefined, true]);
    expect(fact(null, 58)).toEqual(["Ajouter le prix", undefined, true]);
  });
});

describe("aidsFact", () => {
  const aid = (name: string, kind: Aid["kind"], value = "possible"): Aid => ({ name, kind, value, details: "" });

  it("starts with the PTZ, then counts the others", () => {
    const others = [aid("A", "here"), aid("B", "here"), aid("C", "no"), aid("D", "elsewhere")];
    expect(aidsFact([aid("Prêt à taux zéro (PTZ)", "here", "45 000 €"), ...others])).toEqual({
      value: "Prêt à taux zéro : 45 000 €",
      more: "et 2 autres aides possibles",
      hasPtz: true,
    });
    expect(aidsFact([aid("A", "here"), aid("Prêt à taux zéro (PTZ)", "no", "non")])).toEqual({
      value: "Pas de prêt à taux zéro",
      more: "1 autre aide possible",
      hasPtz: false,
    });
  });
});

describe("schoolsFact", () => {
  const answer = (kind: "sector" | "nearest", ...meters: number[]) => ({
    kind,
    schools: meters.map((m) => ({ meters: m }) as KnownSchool & { meters: number }),
  });

  it("gives how far each school is, without taking the nearest for the one of the sector", () => {
    const found: HomeSchools = {
      maternelle: answer("sector", 200),
      elementaire: answer("sector", 460, 700),
      college: answer("sector", 1200),
    };
    expect(schoolsFact(found)).toEqual({
      title: "Écoles de secteur",
      value: "Maternelle à 200 m",
      more: "Élémentaire à 460 m, collège à 1,2 km",
    });
    expect(schoolsFact({ ...found, maternelle: answer("nearest") })).toEqual({
      title: "Écoles",
      value: "Élémentaire à 460 m",
      more: "Collège à 1,2 km",
    });
  });
});

describe("aroundFact", () => {
  it("lists the nearest place of each chosen type", () => {
    const near = (group: "parks" | "market" | "pool", meters: number) => ({ group, poi: null, meters });
    expect(aroundFact([near("parks", 1000), near("market", 2000), near("pool", 3000)], ["parks", "market", "pool"])).toEqual({
      value: "Parc à plus de 1 km, marché à plus de 2 km",
      more: "Piscine à plus de 3 km",
    });
  });

  it("asks which ones matter, and does not take the unknown for nothing", () => {
    expect(aroundFact([], [])).toEqual({ value: "Choisir ce qui compte pour vous", isToDo: true });
    expect(aroundFact([], ["parks"])).toEqual({ value: "Distances pas encore connues" });
  });
});

describe("placesFact", () => {
  const place = (id: string, name: string, lat: number) => ({ id, name, address: "x", lat, lon: 2 });

  it("gives the time to each place", () => {
    const home = housing({ placeTrips: { "1.01,2": { minutes: 14, mode: "walk" } } });
    expect(placesFact([place("p", "Piscine", 1.01), place("q", "Club", 1.02)], home)).toEqual({
      value: "Piscine : 14 min à pied",
      more: "Club à 2,2 km",
    });
    expect(placesFact([place("p", "Piscine", 1.01)], { ...home, locationMeters: 1000 })).toEqual({
      title: "Nos lieux, depuis le centre",
      value: "Piscine : 14 min à pied",
    });
    expect(placesFact([], home)).toEqual({ value: "Ajouter un endroit où vous allez souvent", isToDo: true });
    expect(placesFact(null, home).value).toContain("n'ont pas pu être chargés");
  });
});

describe("listingFact", () => {
  it("starts with the notes, then says where the listing is", () => {
    const fact = (notes: string | null, listingUrl: string | null) =>
      listingFact({ ...NO_DETAILS, notes, listingUrl });
    expect(fact("Lumineux\n3e étage", "https://www.annonces.example/42")).toEqual({
      value: "Lumineux 3e étage",
      more: "annonces.example",
    });
    expect(fact(null, "https://annonces.example/42")).toEqual({ value: "annonces.example" });
    expect(fact(null, null)).toEqual({ value: "Ajouter le lien et vos notes", isToDo: true });
  });
});
