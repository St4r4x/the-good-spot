import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findLink, isReadable, isSameListing, readListing } from "./listing";

const LINK = "https://www.bienici.com/annonce/vente/ville-sur-lac/appartement/2pieces/agence-123";
const SHARED = `Bonjour, J'ai vu cette annonce. Appartement 2 pièces. Lien pour voir : ${LINK}?utm_source=share Merci`;

const disk = (radius: number) => ({ type: "disk", radius, position: { lat: 48.85, lon: 2.25 } });
const listing = (over: object = {}) => ({
  price: 420000,
  surfaceArea: 57.94,
  newProperty: false,
  city: "Ville-sur-Lac",
  postalCode: "92990",
  blurInfo: disk(50),
  description: "Lumineux",
  ...over,
});
const address = (over: object = {}) => ({
  features: [
    {
      geometry: { coordinates: [2.2501, 48.8501] },
      properties: { type: "housenumber", name: "7 Rue du Lac", postcode: "92999", city: "Ville-sur-Lac", citycode: "92999", distance: 13, ...over },
    },
  ],
});

let ad: object | null;
let nearest: object | null;
let asked: URL[];

beforeEach(() => {
  ad = listing();
  nearest = address();
  asked = [];
  vi.stubGlobal("fetch", async (input: string) => {
    const url = new URL(input);
    asked.push(url);
    const answer = url.hostname === "www.bienici.com" ? ad : nearest;
    return answer ? Response.json(answer) : new Response("", { status: 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("findLink", () => {
  it("finds the link in what was pasted or shared", () => {
    expect(findLink(LINK)).toBe(LINK);
    expect(findLink(SHARED)).toBe(LINK);
    expect(findLink(`voir${LINK}#photos`)).toBe(LINK);
    expect(findLink("bienici.com/annonce/agence-123")).toBe("https://www.bienici.com/annonce/agence-123");
    expect(findLink("Voir (www.autre-site.fr/annonce?id=3).")).toBe("https://www.autre-site.fr/annonce?id=3");
  });

  it("leaves an address alone", () => {
    for (const text of ["7 Rue du Lac, 92999 Ville-sur-Lac", "3 bis av. St. Jean 75014", ""]) {
      expect(findLink(text)).toBeNull();
    }
  });
});

describe("a listing", () => {
  it("can only be read from one site", () => {
    expect(isReadable(LINK)).toBe(true);
    expect(isReadable("https://www.bienici.com/recherche/achat/paris")).toBe(false);
    expect(isReadable("https://bienici.com.exemple.fr/annonce/agence-123")).toBe(false);
    expect(isReadable("https://www.autre-site.fr/annonce/agence-123")).toBe(false);
  });

  it("is the same whatever the link", () => {
    expect(isSameListing(LINK, "https://www.bienici.com/annonce/agence-123?q=1")).toBe(true);
    expect(isSameListing(LINK, "https://www.bienici.com/annonce/agence-124")).toBe(false);
    expect(isSameListing("https://a.fr/1", "https://a.fr/1")).toBe(true);
    expect(isSameListing("https://a.fr/1", null)).toBe(false);
  });
});

describe("readListing", () => {
  it("keeps the price, the surface and the nearest address, and nothing else", async () => {
    expect(await readListing(LINK)).toEqual({
      url: LINK,
      price: 420_000,
      surface: 57.9,
      isNew: false,
      town: "Ville-sur-Lac",
      postcode: "92990",
      place: {
        address: "7 Rue du Lac, 92999 Ville-sur-Lac, France",
        lat: 48.8501,
        lon: 2.2501,
        townCode: "92999",
        meters: 50,
      },
    });
    expect(asked.map(({ hostname }) => hostname)).toEqual(["www.bienici.com", "data.geopf.fr"]);
    expect(asked[0].searchParams.get("id")).toBe("agence-123");
  });

  it("knows how far the address can be", async () => {
    const meters = async (blurInfo: object, distance: number) => {
      ad = listing({ blurInfo });
      nearest = address({ distance });
      return (await readListing(LINK)).place?.meters;
    };
    const exact = { type: "exact", position: { lat: 48.85, lon: 2.25 } };
    expect(await meters(exact, 8)).toBeNull();
    expect(await meters(exact, 23)).toBe(30);
    expect(await meters(disk(500), 23)).toBe(500);
    // Too far to say anything about what is around.
    expect(await meters(disk(501), 23)).toBeUndefined();
    expect(await meters(disk(50), 151)).toBeUndefined();
  });

  it("does not guess a place", async () => {
    const place = async () => (await readListing(LINK)).place;
    ad = listing({ blurInfo: { type: "postalCode", bbox: [2.2, 48.8, 2.3, 48.9] } });
    expect(await place()).toBeNull();
    ad = listing({ blurInfo: undefined });
    expect(await place()).toBeNull();
    ad = listing();
    nearest = { features: [] };
    expect(await place()).toBeNull();
    // The rest is still worth keeping when the other service does not answer.
    nearest = null;
    expect(await readListing(LINK)).toMatchObject({ price: 420_000, place: null });
  });

  it("leaves out what is not one number, as for several new flats", async () => {
    ad = listing({ price: [310000, 520000], surfaceArea: [40, 82], newProperty: true });
    expect(await readListing(LINK)).toMatchObject({ price: null, surface: null, isNew: true });
  });

  it("fails when the listing is gone", async () => {
    ad = null;
    await expect(readListing(LINK)).rejects.toThrow("404");
  });
});
