import { beforeEach, expect, it, vi } from "vitest";

const LAKE = { lat: 48.87, lon: 2.33 };
// About 1.1 km for each hundredth of a degree to the north.
const north = (km: number) => LAKE.lat + km / 111;

let files: Record<string, unknown>;
let addresses: (query: URLSearchParams) => object[];
let pois: object[];
let asked: URL[];
let isDown: (url: string) => boolean;
let transit: { lines: unknown[]; stations: unknown[] };

const address = (type: string, name: string, over: object = {}) => ({
  geometry: { coordinates: [2.33, 48.87] },
  properties: { type, name, postcode: "92999", city: "Ville-sur-Lac", citycode: "92999", score: 0.9, ...over },
});
const poi = (toponym: string, category: string, lat = 48.88) => ({
  geometry: { coordinates: [2.33, lat] },
  properties: { toponym, category: [category], city: ["Ville-sur-Lac"], citycode: ["92999"], score: 0.8 },
});

beforeEach(() => {
  vi.resetModules();
  files = {
    padel: [
      [north(3), 2.33, "Padel du Port"],
      [north(1), 2.33, "4PADEL Rive"],
      // Another court of the same club, and one without a name.
      [north(1.05), 2.33, "4padel"],
      [north(0.1), 2.33, null],
    ],
    pool: [
      [north(2), 2.33, "Piscine des Cygnes"],
      [north(30), 2.33, "Piscine du Phare"],
    ],
    sport: [[north(2.5), 2.33, "Les Raquettes", "tennis;badminton"]],
    "details-pool": { [`${north(2)},2.33`]: { address: "3 Quai des Cygnes" } },
  };
  addresses = () => [];
  pois = [];
  asked = [];
  isDown = () => false;
  transit = { lines: [], stations: [] };
  vi.stubGlobal("fetch", async (input: string) => {
    if (isDown(input)) throw new TypeError("Failed to fetch");
    if (input.endsWith("/transit-idf.json")) return Response.json(transit);
    const file = input.match(/\/places\/(.+)\.json$/);
    if (file) return file[1] in files ? Response.json(files[file[1]]) : new Response(null, { status: 404 });
    const url = new URL(input);
    asked.push(url);
    const query = url.searchParams;
    if (url.pathname.endsWith("/reverse")) {
      const [lat, lon] = [Number(query.get("lat")), Number(query.get("lon"))];
      const nearest = address("housenumber", "7 Rue du Lac", { distance: 12 });
      return Response.json({ features: [{ ...nearest, geometry: { coordinates: [lon, lat] } }] });
    }
    return Response.json({ features: query.get("index") === "poi" ? pois : addresses(query) });
  });
});

const search = async (query: string, near: typeof LAKE | null = LAKE) =>
  (await import("./my-place-search")).searchMyPlaces(query, near);
const names = async (query: string) => (await search(query)).map(({ name }) => name);

it("finds a club by its name, with where it is", async () => {
  const [club, ...others] = await search("4 padel");
  expect(others).toEqual([]);
  expect(club).toMatchObject({
    name: "4PADEL Rive",
    label: "4PADEL Rive",
    detail: "Padel · 7 Rue du Lac, Ville-sur-Lac",
    text: "7 Rue du Lac, 92999 Ville-sur-Lac",
    // Its own position, not the one of the address.
    lat: north(1),
    lon: 2.33,
  });
});

it("finds what is of a kind, the nearest first", async () => {
  expect(await names("padel")).toEqual(["4PADEL Rive", "Padel du Port"]);
  expect(await names("piscine")).toEqual(["Piscine des Cygnes", "Piscine du Phare"]);
  expect(await names("tennis")).toEqual(["Les Raquettes"]);
  // Accents and little words do not count.
  expect(await names("la piscine des cygn")).toEqual(["Piscine des Cygnes"]);
});

it("knows its own street better than the nearest address", async () => {
  const [pool] = await search("piscine des cygnes");
  expect(pool.text).toBe("3 Quai des Cygnes, 92999 Ville-sur-Lac");
  expect(pool.detail).toBe("Piscine · 3 Quai des Cygnes, Ville-sur-Lac");
});

it("takes the last words for a town when there is one of that name", async () => {
  addresses = (query) =>
    query.get("type") === "municipality" && "saint phare".startsWith(query.get("q")!)
      ? [address("municipality", "Saint-Phare", { city: "Saint-Phare" })].map((town) => ({
          ...town,
          geometry: { coordinates: [2.33, north(29)] },
        }))
      : [];
  expect(await names("piscine à st phare")).toEqual(["Piscine du Phare"]);
  expect(await names("padel saint phare")).toEqual([]);
});

it("does not take a part of a name for a town", async () => {
  addresses = (query) =>
    query.get("type") === "municipality" ? [address("municipality", "x", { city: "Port-des-Cygnes" })] : [];
  expect(await names("piscine cygnes")).toEqual(["Piscine des Cygnes"]);
});

it("offers addresses, which have no name of their own", async () => {
  addresses = () => [address("housenumber", "5 Rue du Lac"), address("street", "Rue du Lac")];
  const [exact, street] = await search("5 rue du lac");
  expect(exact).toMatchObject({
    name: "5 Rue du Lac",
    detail: "92999 Ville-sur-Lac",
    text: "5 Rue du Lac, 92999 Ville-sur-Lac",
    lat: 48.87,
  });
  expect(exact.label).toBeUndefined();
  expect(street.text).toBe("Rue du Lac, 92999 Ville-sur-Lac");
});

it("leaves out the addresses that only look like the name of a place", async () => {
  addresses = () => [address("street", "Rue du Port", { score: 0.6 })];
  expect(await names("padel port")).toEqual(["Padel du Port"]);
  expect(await names("club port")).toEqual(["Rue du Port"]);
});

it("adds the places of the national list, unless they are already there", async () => {
  pois = [poi("Piscine des Cygnes", "piscine", north(2.05)), poi("Piscine Neuve", "piscine")];
  const found = await search("piscine");
  expect(found.map(({ name }) => name)).toEqual(["Piscine des Cygnes", "Piscine du Phare", "Piscine Neuve"]);
  expect(found[2]).toMatchObject({ label: "Piscine Neuve", detail: "7 Rue du Lac, Ville-sur-Lac", lat: 48.88 });
});

it("cuts a name that is too long to be saved", async () => {
  files.padel = [[48.87, 2.33, "Padel du très très très long club de Ville-sur-Lac"]];
  const [club] = await search("padel");
  expect(club.name).toBe("Padel du très très très long club de Ville-sur-Lac");
  expect(club.label).toBe("Padel du très très très long club de Vil");
});

it("asks for the address of a place once", async () => {
  const { searchMyPlaces } = await import("./my-place-search");
  await searchMyPlaces("4 padel", LAKE);
  await searchMyPlaces("4 padel r", LAKE);
  expect(asked.filter(({ pathname }) => pathname.endsWith("/reverse"))).toHaveLength(1);
});

it("does with what answers", async () => {
  isDown = (url) => url.includes("geopf");
  expect(await search("4 padel")).toMatchObject([
    { name: "4PADEL Rive", detail: "Padel", text: "4PADEL Rive", lat: north(1) },
  ]);
  // Nothing says that there is no such place.
  await expect(search("club inconnu")).rejects.toThrow();
  vi.resetModules();
  isDown = (url) => !url.includes("geopf");
  addresses = () => [address("housenumber", "5 Rue du Lac")];
  expect(await names("5 rue du lac")).toEqual(["5 Rue du Lac"]);
});

it("tells the name of a club from the number of a street", async () => {
  addresses = () => [address("housenumber", "4 Rue Jean Padel")];
  expect(await names("4 padel")).toEqual(["4PADEL Rive", "4 Rue Jean Padel"]);
});

it("does not find a word across two others", async () => {
  files.pool = [[48.87, 2.33, "Piscine Maurice Port"]];
  expect(await names("cinema")).toEqual([]);
  expect(await names("mauriceport")).toEqual(["Piscine Maurice Port"]);
});

it("leaves out what does not help next to the places that are known", async () => {
  const far = { ...address("housenumber", "4 Rue Jean Padel"), geometry: { coordinates: [4, 45] } };
  addresses = () => [far, address("locality", "Padel")];
  expect(await names("4 padel")).toEqual(["4PADEL Rive"]);
  expect(await names("padel")).toEqual(["4PADEL Rive", "Padel du Port"]);
  // A town is not an answer about a doctor.
  addresses = () => [address("municipality", "Ville-sur-Lac")];
  expect(await names("docteur ville")).toEqual([]);
  expect(await names("ville sur")).toEqual(["Ville-sur-Lac"]);
});

it("skips the courts that only have a number or a letter", async () => {
  files.sport = [
    [48.87, 2.33, "Terrain n°1", "tennis"],
    [48.87, 2.34, "Court de tennis 2", "tennis"],
    [48.87, 2.34, "Terrain B", "tennis"],
    [48.87, 2.35, "Tennis Club 92", "tennis"],
  ];
  expect(await names("tennis")).toEqual(["Tennis Club 92"]);
});

it("does not repeat a place that the two lists put at each end of it", async () => {
  pois = [poi("Piscine des Cygnes", "piscine", north(2.6))];
  expect(await names("piscine cygnes")).toEqual(["Piscine des Cygnes"]);
});

it("finds a station, before what is named after it", async () => {
  files.health = [[48.87, 2.33, "Pharmacie de la Gare du Lac"]];
  transit = {
    lines: [{ name: "A", mode: "rer", color: "#ff0000", paths: [] }],
    stations: [{ name: "Gare du Lac", lat: 48.871, lon: 2.33, lines: [0] }],
  };
  const [station, ...others] = await search("gare du lac");
  expect(station).toMatchObject({
    name: "Gare du Lac",
    label: "Gare du Lac",
    detail: "RER A",
    text: "7 Rue du Lac, 92999 Ville-sur-Lac",
    lat: 48.871,
  });
  expect(others.map(({ name }) => name)).toEqual(["Pharmacie de la Gare du Lac"]);
});

it("waits for a few letters", async () => {
  expect(await search(" 4 ")).toEqual([]);
  expect(asked).toEqual([]);
});
