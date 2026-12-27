import { afterEach, describe, expect, it, vi } from "vitest";
import { findTown, findTownArea, inTown, isInTown, ofTown, townOutline } from "./town";

afterEach(() => vi.unstubAllGlobals());

const municipality = (city: string, citycode: string) => ({
  geometry: { coordinates: [2.31, 48.81] },
  properties: { type: "municipality", city, citycode },
});
function answer(...features: object[]) {
  const fetched = vi.fn(async (url: string) => Response.json({ features, url }));
  vi.stubGlobal("fetch", fetched);
  return () => new URL(fetched.mock.calls[0][0]).searchParams;
}

describe("findTown", () => {
  it("finds the centre of a town", async () => {
    const asked = answer(municipality("Ville-sur-Lac", "92999"));
    expect(await findTown("Ville-sur-Lac", "92990")).toEqual({
      code: "92999",
      name: "Ville-sur-Lac",
      lat: 48.81,
      lon: 2.31,
    });
    expect(Object.fromEntries(asked())).toMatchObject({
      q: "Ville-sur-Lac",
      postcode: "92990",
      type: "municipality",
    });
  });

  it("prefers the arrondissement of the postcode to the whole city", async () => {
    answer(municipality("Paris", "75056"), municipality("Paris 14e Arrondissement", "75114"));
    expect(await findTown("Paris", "75014")).toMatchObject({ code: "75114", name: "Paris 14e" });
    expect(await findTown("Paris", null)).toMatchObject({ code: "75056", name: "Paris" });
  });

  it("is null when there is none", async () => {
    const asked = answer();
    expect(await findTown("Nulle-Part", null)).toBeNull();
    expect(asked().has("postcode")).toBe(false);
  });
});

it("asks for the outline of a town, or of an arrondissement", async () => {
  const layerFor = async (code: string) => {
    const asked = answer({ type: "Feature" });
    expect(await townOutline({ code, name: "", lat: 0, lon: 0 })).toEqual({ type: "Feature" });
    expect(asked().get("cql_filter")).toBe(`code_insee='${code}'`);
    return asked().get("typenames");
  };
  expect(await layerFor("92999")).toMatch(/:commune$/);
  expect(await layerFor("75114")).toMatch(/:arrondissement_municipal$/);
  expect(await layerFor("69388")).toMatch(/:arrondissement_municipal$/);
  expect(await layerFor("69003")).toMatch(/:commune$/);
});

it("knows a town without its outline", async () => {
  vi.stubGlobal("fetch", async (url: string) =>
    url.includes("/wfs/")
      ? new Response(null, { status: 503 })
      : Response.json({ features: [municipality("Ville-sur-Lac", "92999")] })
  );
  expect(await findTownArea("Ville-sur-Lac", null)).toMatchObject({ town: { code: "92999" }, outline: null });
});

it("knows whether an address is in a town", () => {
  const town = (code: string) => ({ code, name: "", lat: 0, lon: 0 });
  expect(isInTown("92999", town("92999"))).toBe(true);
  expect(isInTown("92998", town("92999"))).toBe(false);
  expect(isInTown("75114", town("75056"))).toBe(true);
  expect(isInTown("75113", town("75114"))).toBe(false);
});

it("names a town in a sentence", () => {
  const names = ["Montrouge", "Le Lac", "Les Lacs", "La Rive", "Issy", "L'Île", "Paris 14e"];
  expect(names.map(inTown)).toEqual([
    "à Montrouge",
    "au Lac",
    "aux Lacs",
    "à La Rive",
    "à Issy",
    "à L'Île",
    "à Paris 14e",
  ]);
  expect(names.map(ofTown)).toEqual([
    "de Montrouge",
    "du Lac",
    "des Lacs",
    "de La Rive",
    "d'Issy",
    "de L'Île",
    "de Paris 14e",
  ]);
});
