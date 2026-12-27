import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { addressProblem, suggestAddresses } from "./suggestions";

const found = (type: string, name: string, postcode: string, city: string) => ({
  geometry: { coordinates: [2.33, 48.87] },
  properties: { type, name, postcode, city },
});

let features: object[];
let asked: URL[];
beforeEach(() => {
  features = [found("street", "Rue du Lac", "92999", "Ville-sur-Lac")];
  asked = [];
  vi.stubGlobal("fetch", async (input: string) => {
    asked.push(new URL(input));
    return Response.json({ features });
  });
});
afterEach(() => vi.unstubAllGlobals());

const texts = async (query: string) => (await suggestAddresses(query)).map(({ text }) => text);

it("offers addresses while one is typed, those near Paris first", async () => {
  expect(await suggestAddresses(" rue du l ")).toEqual([
    { name: "Rue du Lac", detail: "92999 Ville-sur-Lac", text: "Rue du Lac, 92999 Ville-sur-Lac", lat: 48.87, lon: 2.33 },
  ]);
  const { searchParams } = asked[0];
  expect(searchParams.get("q")).toBe("rue du l");
  expect(searchParams.get("autocomplete")).toBe("1");
  expect(Number(searchParams.get("lat"))).toBeCloseTo(48.86, 1);
});

it("does not ask for a few letters", async () => {
  expect(await suggestAddresses(" ru ")).toEqual([]);
  expect(asked).toEqual([]);
});

it("keeps the number that was typed when only the street is known", async () => {
  features = [
    found("street", "Rue du Lac", "92999", "Ville-sur-Lac"),
    found("housenumber", "5 Rue du Lac", "92998", "Lac-le-Vieux"),
    found("municipality", "Ville-sur-Lac", "92999", "Ville-sur-Lac"),
  ];
  expect(await texts("5 bis rue du lac")).toEqual([
    "5 bis Rue du Lac, 92999 Ville-sur-Lac",
    "5 Rue du Lac, 92998 Lac-le-Vieux",
    "92999 Ville-sur-Lac",
  ]);
  // Those are not numbers of a street.
  features = features.slice(0, 1);
  expect(await texts("92999 rue du lac")).toEqual(["Rue du Lac, 92999 Ville-sur-Lac"]);
});

it("has a vague address chosen from the list, but never insists without one", async () => {
  expect(await addressProblem("rue du lac")).toMatch(/^Choisissez dans la liste/);
  expect(await addressProblem("zac du lac, 92999 Ville-sur-Lac")).toBeNull();
  features = [];
  expect(await addressProblem("zac du lac")).toBeNull();
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  expect(await addressProblem("rue du lac")).toBeNull();
});
