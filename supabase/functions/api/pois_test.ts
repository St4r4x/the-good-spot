import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { GROUPS, groupsOfTags, OLD_GROUPS, type PoiGroup } from "./groups.ts";
import type { Place } from "./pois.ts";
import { get, URLS, withServices } from "./testing.ts";
import { bboxOf, tileOf, tilesIn } from "./tiles.ts";

Deno.test("tiles: a place belongs to one tile, even on a boundary", () => {
  assertEquals(tileOf(48.857, 2.353), [235, 4885]);
  // 2.3 / 0.01 is 229.99999999999997.
  assertEquals(tileOf(48.85, 2.3), [230, 4885]);
});

Deno.test("tiles: an area covers its tiles and no other", () => {
  assertEquals(tilesIn([2.351, 48.851, 2.359, 48.859]), { x1: 235, y1: 4885, x2: 235, y2: 4885 });
  assertEquals(tilesIn([2.35, 48.85, 2.37, 48.86]), { x1: 235, y1: 4885, x2: 236, y2: 4885 });
  // Whichever corner comes first.
  assertEquals(tilesIn([2.37, 48.86, 2.35, 48.85]), { x1: 235, y1: 4885, x2: 236, y2: 4885 });
  assertEquals(bboxOf([[235, 4885], [237, 4886]]), [2.35, 48.85, 2.38, 48.87]);
});

const BBOX = "2.35,48.85,2.37,48.86";
const feature = (lon: number, lat: number, name: string, categories: string[], raw = {}) => ({
  geometry: { coordinates: [lon, lat] },
  properties: { name, categories, datasource: { raw } },
});
const NOTHING = { [URLS.places]: { features: [] } };

Deno.test("pois: only what is asked, then kept", async () => {
  const answers = {
    [URLS.places]: {
      features: [
        feature(2.351, 48.851, "Square A", ["leisure.park"], { osm_id: 7, osm_type: "w" }),
        feature(2.352, 48.852, "Stade", ["sport.pitch"], { sport: "tennis" }),
        feature(2.365, 48.855, "Square B", ["leisure.park"]),
        feature(2.4, 48.851, "Trop loin", ["leisure.park"]),
        feature(2.353, 48.851, "Hôtel", ["accommodation.hotel"]),
      ],
    },
  };
  await withServices(answers, async ({ calls }) => {
    const { body, headers } = await get("pois", { bbox: BBOX, groups: "parks,sport" });
    assertEquals(body.partial, false);
    assertEquals(body.pois, [
      { lat: 48.851, lon: 2.351, name: "Square A", group: "parks", sport: null },
      { lat: 48.852, lon: 2.352, name: "Stade", group: "sport", sport: "tennis" },
      { lat: 48.855, lon: 2.365, name: "Square B", group: "parks", sport: null },
    ]);
    assertEquals(headers.get("cache-control"), "private, max-age=86400");
    const { categories, filter, limit } = calls(URLS.places)[0].params;
    assertStringIncludes(categories, "leisure.park");
    assertFalse(categories.includes("education"));
    assertEquals([filter, limit], ["rect:2.35,48.85,2.37,48.86", "500"]);

    const [write] = calls(URLS.writeCache);
    assertEquals(write.headers.get("prefer"), "resolution=merge-duplicates,return=minimal");
    // Empty tiles too: nothing there is worth knowing.
    assertEquals(
      write.body.map((r: { tile_x: number; tile_y: number; poi_group: string; pois: Place[] }) =>
        [r.tile_x, r.tile_y, r.poi_group, r.pois.length].join()
      ).sort(),
      ["235,4885,parks,1", "235,4885,sport,1", "236,4885,parks,1", "236,4885,sport,0"],
    );
  });
});

const place = (over: Partial<Place> = {}): Place => ({
  lat: 48.851,
  lon: 2.351,
  name: "Connu",
  group: "parks",
  sport: null,
  ...over,
});
const cached = (x: number, group: string, ...pois: Place[]) => ({ x, y: 4885, group, pois });

Deno.test("pois: what is known is not searched again, nor counted", async () => {
  const known = place();
  const outside = place({ lon: 2.3699, name: "À côté" });
  const answers = {
    [URLS.readCache]: [cached(235, "parks", known), cached(236, "parks", outside)],
  };
  await withServices(answers, async ({ calls }) => {
    const { body } = await get("pois", { bbox: "2.35,48.85,2.365,48.86", groups: "parks" });
    assertEquals(body.pois.map((p: Place) => p.name), ["Connu"]);
    assertEquals(calls(URLS.quota), []);
    assertEquals(calls(URLS.readCache)[0].body, {
      p_x1: 235,
      p_y1: 4885,
      p_x2: 236,
      p_y2: 4885,
      p_groups: ["parks"],
    });
  });
});

Deno.test("pois: only searches the missing tiles and groups, without repeating", async () => {
  const known = place();
  const answers = {
    ...NOTHING,
    [URLS.readCache]: [cached(235, "parks", known), cached(236, "parks"), cached(237, "sport")],
    [URLS.places]: {
      features: [
        feature(2.351, 48.851, "Connu", ["leisure.park"]),
        feature(2.375, 48.851, "Nouveau", ["leisure.park"]),
      ],
    },
  };
  await withServices(answers, async ({ calls }) => {
    const { body } = await get("pois", { bbox: "2.35,48.85,2.38,48.86", groups: "parks" });
    assertEquals(body.pois.map((p: Place) => p.name), ["Connu", "Nouveau"]);
    assertEquals(calls(URLS.places)[0].params.filter, "rect:2.37,48.85,2.38,48.86");
    assertEquals(calls(URLS.quota).length, 1);
  });
});

Deno.test("pois: says when places are missing, and does not keep that answer", async () => {
  const square = feature(2.351, 48.851, "Square", ["leisure.park"]);
  const cases: [groups: string, found: number][] = [
    // Geoapify stops there.
    ["parks", 500],
    // It cannot tell padel from other sports.
    ["parks,padel", 1],
  ];
  for (const [groups, found] of cases) {
    const answers = { [URLS.places]: { features: Array(found).fill(square) } };
    await withServices(answers, async ({ calls }) => {
      const { body, headers } = await get("pois", { bbox: BBOX, groups });
      assertEquals([body.partial, body.pois.length], [true, found]);
      assertEquals(calls(URLS.writeCache), []);
      assertEquals(headers.get("cache-control"), "no-store");
    });
  }
});

Deno.test("pois: does not ask Geoapify for what it does not know", async () => {
  await withServices(NOTHING, async ({ calls }) => {
    const { body } = await get("pois", { bbox: BBOX, groups: "padel,pool" });
    assertEquals(body, { pois: [], partial: true });
    assertEquals(calls(URLS.places), []);
  });
});

Deno.test("pois: a failure of Geoapify is an error", async () => {
  const answers = { [URLS.places]: () => new Response("", { status: 400 }) };
  await withServices(answers, async () => {
    assertEquals((await get("pois", { bbox: BBOX, groups: "parks" })).status, 502);
  });
});

const NEW_GROUPS = (Object.keys(GROUPS) as PoiGroup[]).filter((g) => !OLD_GROUPS.includes(g));
const groupsOf = (tags: Record<string, string>) => groupsOfTags(tags, NEW_GROUPS);

Deno.test("groups: a crèche is not a school, whatever the tag", () => {
  const kindergarten = { amenity: "kindergarten" };
  assertEquals(groupsOf({ amenity: "school", name: "Jules Ferry" }), ["school"]);
  assertEquals(groupsOf({ ...kindergarten, name: "École maternelle Prévert" }), ["school"]);
  assertEquals(groupsOf({ ...kindergarten, name: "Les Lilas", "school:FR": "maternelle" }), [
    "school",
  ]);
  assertEquals(groupsOf({ ...kindergarten, name: "Crèche des Petits" }), ["childcare"]);
  assertEquals(groupsOf({ amenity: "childcare" }), ["childcare"]);
});

Deno.test("groups: a place in several groups is found in each", () => {
  const centre = { leisure: "sports_centre", sport: "swimming; padel" };
  assertEquals(groupsOf(centre), ["padel", "pool", "sport"]);
  // Only what was asked.
  assertEquals(groupsOfTags(centre, ["pool"]), ["pool"]);
  assertEquals(groupsOf({ leisure: "fitness_centre" }), ["gym"]);
});

Deno.test("groups: the shop of a petrol station is not a grocery", () => {
  assertEquals(groupsOf({ shop: "convenience", amenity: "fuel" }), []);
  assertEquals(groupsOf({ shop: "convenience" }), ["grocery"]);
});

Deno.test("groups: padel and pools, however they are described", () => {
  assertEquals(groupsOf({ leisure: "pitch", sport: "paddle_tennis" }), ["padel", "sport"]);
  assertEquals(groupsOf({ leisure: "sports_centre", name: "Tennis & Padel Club" }), [
    "padel",
    "sport",
  ]);
  assertEquals(groupsOf({ sport: "padel", building: "yes" }), ["padel"]);
  // In one word, as a chain of clubs writes it.
  assertEquals(groupsOf({ leisure: "sports_centre", name: "4PADEL" }), ["padel", "sport"]);
  assertEquals(groupsOf({ leisure: "water_park", name: "Espace nautique" }), ["pool"]);
  assertEquals(groupsOf({ sport: "swimming", building: "yes" }), ["pool"]);
  assertEquals(groupsOf({ leisure: "sports_centre", name: "Piscine municipale" }), [
    "pool",
    "sport",
  ]);
  // Neither the shops, nor what only has the name.
  assertEquals(groupsOf({ shop: "sports", sport: "swimming;padel", name: "Padel avenue" }), []);
  assertEquals(groupsOf({ amenity: "restaurant", name: "La Piscine" }), ["catering"]);
});

Deno.test("groups: what residents keep for themselves is left out", () => {
  assertEquals(groupsOf({ leisure: "pitch", access: "private" }), []);
  assertEquals(groupsOf({ leisure: "swimming_pool", access: "private" }), []);
  assertEquals(groupsOf({ leisure: "swimming_pool" }), []);
  assertEquals(groupsOf({ leisure: "swimming_pool", access: "yes" }), ["pool"]);
  assertEquals(groupsOf({ leisure: "garden" }), []);
  assertEquals(groupsOf({ leisure: "garden", name: "Jardin des Plantes" }), ["parks"]);
  assertEquals(
    groupsOf({ leisure: "garden", name: "Résidence du Parc", "garden:type": "residential" }),
    [],
  );
});

Deno.test("groups: Geoapify's categories, with the same exceptions", async () => {
  const answers = {
    [URLS.places]: {
      features: [
        feature(2.351, 48.851, "Marché", ["commercial.marketplace"]),
        feature(2.351, 48.851, "Fournil", ["commercial.food_and_drink.bakery"]),
        feature(2.351, 48.851, "Tennis", ["sport.pitch"], { access: "private" }),
      ],
    },
  };
  await withServices(answers, async ({ calls }) => {
    const { body } = await get("pois", { bbox: BBOX, groups: "market,bakery,sport" });
    assertEquals(body.pois.map((p: Place) => p.group), ["market", "bakery"]);
    const { categories } = calls(URLS.places)[0].params;
    assertStringIncludes(categories, "commercial.marketplace,commercial.food_and_drink.bakery,");
  });
});

Deno.test("groups: pages opened before 2.1.0 still get an answer", async () => {
  const features = [feature(2.351, 48.851, "École", ["education.school"])];
  await withServices({ [URLS.places]: { features } }, async () => {
    const { body } = await get("pois", { bbox: BBOX, groups: "education,commerce" });
    assertEquals(body.pois.map((p: Place) => p.group), ["education"]);
  });
});

Deno.test("pois: works without its cache", async () => {
  const broken = () => new Response("", { status: 500 });
  const answers = { ...NOTHING, [URLS.readCache]: broken, [URLS.writeCache]: broken };
  await withServices(answers, async ({ logs }) => {
    assertEquals((await get("pois", { bbox: BBOX, groups: "parks" })).status, 200);
    assertEquals(logs.length, 2);
  });
});

Deno.test("pois: stops at the limit before searching", async () => {
  await withServices({ [URLS.quota]: () => Response.json(false) }, async ({ calls }) => {
    assertEquals((await get("pois", { bbox: BBOX, groups: "parks" })).status, 429);
    assertEquals(calls(URLS.places), []);
  });
});
