import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { dedupe, isDuplicate, type Place, similarity } from "./dedupe.ts";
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

const place = (over: Partial<Place> = {}): Place => ({
  lat: 48.85,
  lon: 2.35,
  name: "Pharmacie du Village",
  group: "health",
  source: "geoapify",
  osm_id: null,
  osm_type: null,
  sport: null,
  ...over,
});

Deno.test("similarity: 1 for the same name, whatever the accents and the case", () => {
  assertEquals(similarity("Écoles Élémentaire", "ecoles elementaire"), 1);
  assertEquals(similarity("abcd", "bcde"), 0.75);
  assertEquals(similarity("Pharmacie", null), 0);
  assertEquals(similarity(null, null), 0);
  assert(similarity("Pharmacie du Village", "Boulangerie Martin") < 0.8);
});

Deno.test("duplicates: the same OpenStreetMap object, written in either way", () => {
  const geoapify = place({ osm_id: 603506496, osm_type: "w" });
  const overpass = place({ source: "overpass", osm_id: 603506496, osm_type: "way", name: "X" });
  assertEquals(dedupe([geoapify, overpass]), [geoapify]);
  assertEquals(dedupe([geoapify, { ...overpass, osm_type: "node" }]).length, 2);
  // Not certain, so both are kept.
  assertEquals(dedupe([{ ...geoapify, osm_type: null }, overpass]).length, 2);
});

Deno.test("duplicates: close, with a similar name, in the same group", () => {
  const twin = place({ source: "overpass", lat: 48.850004, name: "pharmacie du village" });
  assertEquals(dedupe([place(), twin]), [place()]);
  for (
    const other of [{ lat: 48.9 }, { name: "Boulangerie Martin" }, { name: null }, {
      group: "grocery",
    }]
  ) {
    assertEquals(dedupe([place(), { ...twin, ...other } as Place]).length, 2);
  }
});

Deno.test("duplicates: the first one is kept", () => {
  const overpass = place({ source: "overpass", name: "Le Petit Café" });
  const other = place({ source: "overpass", name: "Autre lieu", lat: 48.9 });
  assertEquals(dedupe([overpass, other, place({ name: "Le Petit Cafe" })]), [overpass, other]);
});

Deno.test("duplicates: the same ones as when comparing every pair, but fast", () => {
  let seed = 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  const places = Array.from({ length: 900 }, () =>
    place({
      lat: 48.85 + random() * 0.004,
      lon: 2.35 + random() * 0.004,
      name: pick(["Franprix", "Franprix Rivoli", "Monoprix", "Le Square", null]),
      group: pick(["grocery", "parks"]),
      source: pick(["geoapify", "overpass"]),
      osm_id: pick([null, Math.floor(random() * 150)]),
      osm_type: pick(["n", "node", "w", "way", null]),
    }));
  const expected: Place[] = [];
  for (const one of places) {
    if (!expected.some((kept) => isDuplicate(kept, one))) expected.push(one);
  }
  assert(expected.length < 700);
  assertEquals(dedupe(places), expected);

  // About the restaurants of a 60 minute zone around Paris.
  const restaurants = Array.from({ length: 20_000 }, (_, i) =>
    place({
      lat: 48.8 + random() * 0.12,
      lon: 2.25 + random() * 0.17,
      name: `Restaurant ${i}`,
      osm_id: i,
      osm_type: "node",
    }));
  const start = performance.now();
  assertEquals(dedupe(restaurants).length, 20_000);
  assert(performance.now() - start < 1000);
});

const BBOX = "2.35,48.85,2.37,48.86";
const feature = (lon: number, lat: number, name: string, categories: string[], raw = {}) => ({
  geometry: { coordinates: [lon, lat] },
  properties: { name, categories, datasource: { raw } },
});
const NOTHING = { [URLS.places]: { features: [] }, [URLS.overpass]: { elements: [] } };

Deno.test("pois: both sources without duplicates, only what is asked, then kept", async () => {
  const answers = {
    [URLS.places]: {
      features: [
        feature(2.351, 48.851, "Square A", ["leisure.park"], { osm_id: 7, osm_type: "w" }),
        feature(2.352, 48.852, "Stade", ["sport.pitch"], { sport: "tennis" }),
        feature(2.4, 48.851, "Trop loin", ["leisure.park"]),
        feature(2.353, 48.851, "Hôtel", ["accommodation.hotel"]),
      ],
    },
    [URLS.overpass]: {
      elements: [
        {
          type: "way",
          id: 7,
          center: { lat: 48.8511, lon: 2.3511 },
          tags: { leisure: "park", name: "Square A" },
        },
        {
          type: "node",
          id: 8,
          lat: 48.855,
          lon: 2.365,
          tags: { leisure: "park", name: "Square B" },
        },
        { type: "relation", id: 9, tags: { leisure: "park" } },
        { type: "node", id: 10, lat: 48.855, lon: 2.365 },
      ],
    },
  };
  await withServices(answers, async ({ calls }) => {
    const { body, headers } = await get("pois", { bbox: BBOX, groups: "parks,sport" });
    assertEquals(body.partial, false);
    assertEquals(body.pois, [
      { lat: 48.8511, lon: 2.3511, name: "Square A", group: "parks", sport: null },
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

Deno.test("pois: the query to OpenStreetMap", async () => {
  await withServices(NOTHING, async ({ calls }) => {
    await get("pois", { bbox: BBOX, groups: "parks,public_transport" });
    const query = new URLSearchParams(calls(URLS.overpass)[0].body).get("data")!;
    assertStringIncludes(query, 'nwr["leisure"="park"](48.85,2.35,48.86,2.37);');
    // Relations only group stops that are already there.
    assertStringIncludes(query, 'nw["public_transport"="platform"](48.85,2.35,48.86,2.37);');
    assertFalse(query.includes("amenity"));
  });
});

const cached = (x: number, group: string, ...pois: Place[]) => ({ x, y: 4885, group, pois });

Deno.test("pois: what is known is not searched again, nor counted", async () => {
  const known = place({ lat: 48.851, lon: 2.351, group: "parks", name: "Connu" });
  const outside = place({ lat: 48.851, lon: 2.3699, group: "parks", name: "À côté" });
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
  const known = place({ lat: 48.851, lon: 2.351, group: "parks", name: "Connu" });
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

Deno.test("pois: says when OpenStreetMap is missing, and does not keep that answer", async () => {
  for (
    const outage of [new Response("", { status: 504 }), new Error("timeout"), new Response("<")]
  ) {
    const answers = {
      [URLS.places]: { features: [feature(2.351, 48.851, "Square", ["leisure.park"])] },
      [URLS.overpass]: () => outage,
    };
    await withServices(answers, async ({ calls }) => {
      const { body, headers } = await get("pois", { bbox: BBOX, groups: "parks" });
      assertEquals([body.partial, body.pois.length], [true, 1]);
      assertEquals(calls(URLS.writeCache), []);
      assertEquals(headers.get("cache-control"), "no-store");
    });
  }
});

Deno.test("pois: OpenStreetMap is enough when Geoapify fails, and both failing is an error", async () => {
  const [square] = [{ type: "node", id: 1, lat: 48.851, lon: 2.351, tags: { leisure: "park" } }];
  const answers = {
    [URLS.places]: () => new Response("", { status: 400 }),
    [URLS.overpass]: { elements: [square] },
  };
  await withServices(answers, async ({ calls }) => {
    const { body } = await get("pois", { bbox: BBOX, groups: "parks" });
    assertEquals([body.partial, body.pois.length], [false, 1]);
    assertEquals(calls(URLS.writeCache).length, 1);
  });
  const outage = { ...answers, [URLS.overpass]: () => new Response("", { status: 504 }) };
  await withServices(outage, async () => {
    assertEquals((await get("pois", { bbox: BBOX, groups: "parks" })).status, 502);
  });
});

// Names of what is found for `groups`, by group, when OpenStreetMap holds these tags.
async function found(groups: string, places: object[]) {
  const elements = places.map((tags, id) => ({ type: "node", id, lat: 48.851, lon: 2.351, tags }));
  const names: Record<string, string[]> = {};
  await withServices({ ...NOTHING, [URLS.overpass]: { elements } }, async () => {
    const { body } = await get("pois", { bbox: BBOX, groups });
    for (const { group, name } of body.pois) (names[group] ??= []).push(name);
  });
  return names;
}

Deno.test("groups: a crèche is not a school, whatever the tag", async () => {
  const places = [
    { amenity: "school", name: "Jules Ferry" },
    { amenity: "kindergarten", name: "École maternelle Prévert" },
    { amenity: "kindergarten", name: "Les Lilas", "school:FR": "maternelle" },
    { amenity: "kindergarten", name: "Crèche des Petits" },
    { amenity: "childcare", name: "Halte-garderie" },
  ];
  assertEquals(await found("school,childcare", places), {
    school: ["Jules Ferry", "École maternelle Prévert", "Les Lilas"],
    childcare: ["Crèche des Petits", "Halte-garderie"],
  });
});

Deno.test("groups: a place in several groups is found in each", async () => {
  const places = [
    { leisure: "sports_centre", name: "Centre", sport: "swimming; padel" },
    { leisure: "pitch", name: "Stade", sport: "paddle_tennis" },
    { leisure: "fitness_centre", name: "Salle" },
  ];
  assertEquals(await found("sport,padel,pool,gym", places), {
    sport: ["Centre", "Stade"],
    padel: ["Centre"],
    pool: ["Centre"],
    gym: ["Salle"],
  });
  // Only what was asked.
  assertEquals(await found("pool", places), { pool: ["Centre"] });
});

Deno.test("groups: what residents keep for themselves is left out", async () => {
  const places = [
    { leisure: "pitch", name: "Tennis de la résidence", access: "private" },
    { leisure: "swimming_pool", name: "Piscine de la résidence", access: "private" },
    { leisure: "swimming_pool", name: "Piscine municipale", access: "yes" },
    { leisure: "garden", name: "Jardin des Plantes" },
    { leisure: "garden" },
    { leisure: "garden", name: "Résidence du Parc", "garden:type": "residential" },
  ];
  assertEquals(await found("sport,pool,parks", places), {
    pool: ["Piscine municipale"],
    parks: ["Jardin des Plantes"],
  });
});

Deno.test("groups: the queries for padel, pools and shops", async () => {
  await withServices(NOTHING, async ({ calls }) => {
    await get("pois", { bbox: BBOX, groups: "padel,pool" });
    const query = new URLSearchParams(calls(URLS.overpass)[0].body).get("data")!;
    assertStringIncludes(query, 'nwr["leisure"]["sport"~"(^|;) *padel *(;|$)"](48.85,2.35');
    assertStringIncludes(
      query,
      '["leisure"="swimming_pool"]["access"~"^(yes|public|permissive)$"]',
    );
    // Geoapify cannot tell them apart from other sports.
    assertEquals(calls(URLS.places), []);

    await get("pois", { bbox: BBOX, groups: "market,bakery,food_shop" });
    const { categories } = calls(URLS.places)[0].params;
    assertStringIncludes(categories, "commercial.marketplace,commercial.food_and_drink.bakery,");
  });
});

Deno.test("groups: pages opened before 2.1.0 still get an answer", async () => {
  const places = [{ amenity: "school", name: "École" }, { shop: "convenience", name: "Épicerie" }];
  assertEquals(await found("education,commerce", places), {
    education: ["École"],
    commerce: ["Épicerie"],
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
