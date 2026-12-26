import {
  assert,
  assertEquals,
  assertFalse,
  assertRejects,
  assertStringIncludes,
} from "@std/assert";
import { generateKeyPair } from "jose";
import { handle } from "./handler.ts";
import { type Call, get, KEY, token, URLS, withServices } from "./testing.ts";

const ZONE = { address: "10 rue de Rivoli", minutes: "45", mode: "transit" };
const HOUSING = {
  address: "12 rue de Liège",
  work1_lat: "48.85",
  work1_lon: "2.35",
  work2_lat: "48.86",
  work2_lon: "2.36",
};
const SQUARE = { type: "Polygon", coordinates: [[[2, 48], [3, 48], [3, 49], [2, 48]]] };
const GEOAPIFY_ZONE = {
  type: "FeatureCollection",
  features: [{ type: "Feature", id: "geoapify" }],
};
const NO_STOPS = { all: [] };
const down = (status: number, body = "") => new Response(body, { status });
const OUTAGES = [
  () => down(503),
  () => new Response("<html>"),
  () => ({ unexpected: true }),
  () => new Error("no answer"),
];
const seconds = (time: number) => ({ features: [{ properties: { time } }] });
const METRO = {
  duration: 1200,
  startTime: "2027-01-05T07:30:00Z",
  endTime: "2027-01-05T07:50:00Z",
  transfers: 0,
  legs: [{
    mode: "SUBWAY",
    startTime: "2027-01-05T07:30:00Z",
    endTime: "2027-01-05T07:50:00Z",
    duration: 1200,
    from: { name: "Liège" },
    to: { name: "Saint-Lazare" },
    routeShortName: "13",
  }],
};
const hours = (calls: Call[]) => calls.map((c) => c.params.time.slice(11)).sort();

Deno.test("answers the browser's preliminary request, from any page", async () => {
  const response = await handle(new Request("http://localhost/api/zone", { method: "OPTIONS" }));
  assertEquals(response.status, 204);
  assertEquals(response.headers.get("access-control-allow-origin"), "*");
  assertStringIncludes(response.headers.get("access-control-allow-headers")!, "authorization");
});

Deno.test("refuses who is not signed in, in a way the page can read", async () => {
  const other = await generateKeyPair("ES256");
  await withServices({}, async ({ calls }) => {
    for (
      const authorization of [
        "",
        "Bearer sb_publishable_key",
        `Bearer ${await token({ audience: "other" })}`,
        `Bearer ${await token({ expires: "-1h" })}`,
        `Bearer ${await token({ key: other.privateKey })}`,
      ]
    ) {
      for (const path of ["zone", "housing", "place", "trips", "pois"]) {
        const { status, headers } = await get(path, ZONE, authorization);
        assertEquals(status, 401);
        assertEquals(headers.get("access-control-allow-origin"), "*");
      }
    }
    assertEquals(calls(URLS.geocode), []);
  });
});

Deno.test("does not tell people to sign in again when the keys cannot be read", async () => {
  // Its own copy of the module, without the keys kept from the other tests.
  const copy = "./auth.ts?without-keys";
  const { userIdOf } = await import(copy) as typeof import("./auth.ts");
  const headers = { Authorization: `Bearer ${await token()}` };
  const answers = { [URLS.keys]: () => down(503) };
  await withServices(answers, async () => {
    await assertRejects(() => userIdOf(new Request("http://localhost/api/zone", { headers })));
  });
});

Deno.test("does not know other addresses nor methods", async () => {
  await withServices({}, async () => {
    assertEquals((await get("other", {})).status, 404);
    const post = await handle(new Request("http://localhost/api/zone", { method: "POST" }));
    assertEquals(post.status, 405);
  });
});

Deno.test("rejects invalid requests before calling anyone", async () => {
  await withServices({}, async ({ calls }) => {
    const invalid: [string, Record<string, string>][] = [
      ["zone", { minutes: "45" }],
      ["zone", { ...ZONE, address: " " }],
      ...["0", "61", "-5", "abc", "10.5"].map((minutes): [string, Record<string, string>] => [
        "zone",
        { ...ZONE, minutes },
      ]),
      ["zone", { ...ZONE, mode: "teleport" }],
      ...["9:00", "24:00", "09:60", "09:00:00", "", "demain"].flatMap(
        (time): [string, Record<string, string>][] => [
          ["zone", { ...ZONE, arrive_at: time }],
          ["housing", { ...HOUSING, arrive_at2: time }],
        ],
      ),
      ...["teleport", "walk,teleport", "", "walk,"].map(
        (modes2): [string, Record<string, string>] => ["housing", { ...HOUSING, modes2 }],
      ),
      ["housing", { ...HOUSING, work1_lat: "north" }],
      ["pois", { bbox: "2,48,3", groups: "parks" }],
      ["pois", { bbox: "2,48,3,x", groups: "parks" }],
      ["pois", { bbox: "2,48,2.1,48.1", groups: "parks,castles" }],
      // The whole world, then the whole region with too many groups.
      ["pois", { bbox: "-180,-90,180,90", groups: "parks" }],
      ["pois", { bbox: "1.44,48.12,3.56,49.24", groups: "parks,sport,health,commerce,culture" }],
    ];
    for (const [path, params] of invalid) {
      const { status, body } = await get(path, params);
      assertEquals(status, 400, JSON.stringify([path, params]));
      assertEquals(typeof body.detail, "string");
    }
    assertEquals(calls(URLS.geocode), []);
    assertEquals(calls(URLS.quota), []);
  });
});

Deno.test("counts each person's calculations, and stops at the limit", async () => {
  await withServices({ [URLS.ignZone]: { geometry: SQUARE } }, async ({ calls }) => {
    assertEquals((await get("zone", { ...ZONE, mode: "walk" })).status, 200);
    assertEquals(calls(URLS.quota)[0].body, { p_key: "user:u1", p_limit: 200, p_cost: 1 });
    assertEquals(calls(URLS.quota)[0].headers.get("apikey"), "sb_secret_test");
  });
  await withServices({ [URLS.quota]: () => Response.json(false) }, async ({ calls }) => {
    const { status, body } = await get("zone", ZONE);
    // The page has its own words for this one.
    assertEquals([status, body.detail], [429, null]);
    assertEquals(calls(URLS.geocode), []);
  });
});

Deno.test("explains an unknown address", async () => {
  await withServices({ [URLS.geocode]: { features: [] } }, async () => {
    const { status, body } = await get("zone", { ...ZONE, address: "nulle part" });
    assertEquals([status, body.detail], [404, "Adresse introuvable : nulle part"]);
  });
});

Deno.test("a transit zone follows the timetable", async () => {
  await withServices({ [URLS.stops]: NO_STOPS }, async ({ calls }) => {
    const { body } = await get("zone", { ...ZONE, arrive_at: "10:30" });
    assertEquals(body.estimated, false);
    assertEquals([body.lat, body.lon], [48.855, 2.359]);
    assertEquals(body.resolved_address, "10 Rue de Rivoli, 75004 Paris");
    assertEquals(body.isochrone.features[0].geometry.type, "MultiPolygon");
    const [early, onTime] = hours(calls(URLS.stops));
    // 10:30 in Paris is an hour earlier in UTC in winter, two in summer.
    assert(["08:20:00Z", "09:20:00Z"].includes(early));
    assertEquals(onTime, early.replace("20", "30"));
  });
});

Deno.test("a zone can be kept a day by the browser, unless it is estimated", async () => {
  await withServices({ [URLS.stops]: NO_STOPS, [URLS.isoline]: GEOAPIFY_ZONE }, async () => {
    const { headers } = await get("zone", ZONE);
    assertEquals(headers.get("cache-control"), "private, max-age=86400");
  });
  await withServices({ [URLS.stops]: () => down(503), [URLS.isoline]: GEOAPIFY_ZONE }, async () => {
    assertEquals((await get("zone", ZONE)).headers.get("cache-control"), "no-store");
  });
});

Deno.test("walking and driving zones come from IGN, cycling from Geoapify", async () => {
  const answers = { [URLS.ignZone]: { geometry: SQUARE }, [URLS.isoline]: GEOAPIFY_ZONE };
  await withServices(answers, async ({ calls }) => {
    for (const [mode, profile] of [["walk", "pedestrian"], ["drive", "car"]]) {
      const { body } = await get("zone", { ...ZONE, mode });
      assertEquals(body.isochrone.features[0].geometry, SQUARE);
      const { params } = calls(URLS.ignZone).at(-1)!;
      assertEquals([params.profile, params.point], [profile, "2.359,48.855"]);
      assertEquals([params.costValue, params.timeUnit], ["45", "minute"]);
      assertEquals(params.direction, "arrival");
    }
    const { body } = await get("zone", { ...ZONE, mode: "bicycle" });
    assertEquals([body.isochrone, body.estimated], [GEOAPIFY_ZONE, false]);
    assertEquals(calls(URLS.isoline)[0].params.range, "2700");
  });
});

Deno.test("Geoapify takes over a zone when a service fails", async () => {
  for (const outage of OUTAGES) {
    for (const [mode, url] of [["transit", URLS.stops], ["walk", URLS.ignZone]]) {
      await withServices({ [url]: outage, [URLS.isoline]: GEOAPIFY_ZONE }, async ({ calls }) => {
        const { body } = await get("zone", { ...ZONE, mode });
        assertEquals(body.isochrone, GEOAPIFY_ZONE);
        assertEquals(body.estimated, mode === "transit");
        assertEquals(calls(URLS.isoline)[0].params.mode, mode);
      });
    }
  }
});

Deno.test("Geoapify takes over past what Transitous allows in a day", async () => {
  const quota = ({ body }: Call) => Response.json(body.p_key !== "transitous");
  await withServices(
    { [URLS.quota]: quota, [URLS.isoline]: GEOAPIFY_ZONE },
    async ({ calls }) => {
      assertEquals((await get("zone", ZONE)).body.estimated, true);
      const asked = calls(URLS.quota).map((c) => c.body).find((b) => b.p_key === "transitous");
      assertEquals(asked, { p_key: "transitous", p_limit: 700, p_cost: 2 });
    },
  );
});

Deno.test("a failing service is logged without the address nor the key", async () => {
  const answers = {
    [URLS.stops]: () => down(503, "one=48.855,2.359"),
    [URLS.isoline]: () => down(500, `${"x".repeat(295)}${KEY}`),
  };
  await withServices(answers, async ({ logs }) => {
    const { status, body } = await get("zone", ZONE);
    assertEquals(status, 502);
    assertStringIncludes(body.detail, "ne répond pas");
    const text = logs.join("\n");
    assertStringIncludes(text, "transit");
    assertStringIncludes(text, "503");
    assertStringIncludes(text, "500");
    assertFalse(text.includes("48.85"));
    assertFalse(text.includes("Rivoli"));
    assertFalse(text.includes(KEY.slice(0, 5)), text);
  });
  const lost = new TypeError(`error sending request for url (https://x?apiKey=${KEY}&text=Rivoli)`);
  await withServices({ [URLS.geocode]: lost }, async ({ logs }) => {
    assertEquals((await get("zone", ZONE)).status, 502);
    assertFalse(/geoapify-key|Rivoli/.test(logs.join()), logs.join());
  });
});

Deno.test("says when Geoapify's own quota is used up", async () => {
  await withServices({ [URLS.geocode]: () => down(429) }, async () => {
    const { status, body } = await get("zone", ZONE);
    assertEquals(status, 503);
    assertStringIncludes(body.detail, "demain");
  });
});

Deno.test("says so when the Geoapify key is missing", async () => {
  Deno.env.delete("GEOAPIFY_API_KEY");
  try {
    await withServices({}, async ({ calls, logs }) => {
      assertEquals((await get("zone", ZONE)).status, 503);
      assertStringIncludes(logs.join(), "GEOAPIFY_API_KEY");
      assertEquals(calls(URLS.geocode), []);
    });
  } finally {
    Deno.env.set("GEOAPIFY_API_KEY", KEY);
  }
});

Deno.test("housing: the best trip of each person, with their own modes and hour", async () => {
  const answers = {
    [URLS.plan]: { itineraries: [METRO] },
    [URLS.ignRoute]: { duration: 15, geometry: "by road" },
  };
  await withServices(answers, async ({ calls }) => {
    const { body } = await get("housing", {
      ...HOUSING,
      modes1: "transit",
      modes2: "transit,drive,drive",
      arrive_at2: "10:00",
    });
    assertEquals([body.time_to_work1_minutes, body.time_to_work2_minutes], [20, 15]);
    assertEquals(body.trip_to_work1.legs[0].line, "13");
    const path = { points: "by road", precision: 5 };
    assertEquals(body.trip_to_work2, { mode: "drive", legs: [], path });
    const asked = Object.fromEntries(
      calls(URLS.plan).map((c) => [c.params.toPlace, Number(c.params.time.slice(11, 13))]),
    );
    assertEquals(asked["48.86,2.36"] - asked["48.85,2.35"], 1);
    // A repeated mode counts once.
    const [drive, ...others] = calls(URLS.ignRoute);
    assertEquals(others, []);
    assertEquals([drive.params.start, drive.params.end], ["2.359,48.855", "2.36,48.86"]);
  });
});

Deno.test("housing: by bicycle, from Geoapify", async () => {
  await withServices({ [URLS.routing]: seconds(610) }, async ({ calls }) => {
    const { body } = await get("housing", { ...HOUSING, modes1: "bicycle", modes2: "bicycle" });
    assertEquals(body.time_to_work1_minutes, 10);
    assertEquals(body.trip_to_work1, { mode: "bicycle", legs: [], path: null });
    assertEquals(calls(URLS.routing)[0].params.waypoints, "48.855,2.359|48.85,2.35");
  });
});

Deno.test("housing: keeps a duration when the steps are not known", async () => {
  for (const outage of OUTAGES) {
    const answers = {
      [URLS.plan]: outage,
      [URLS.ignRoute]: outage,
      [URLS.routing]: seconds(1800),
    };
    await withServices(answers, async () => {
      const { body } = await get("housing", { ...HOUSING, modes1: "transit", modes2: "drive" });
      assertEquals([body.time_to_work1_minutes, body.trip_to_work1], [30, null]);
      assertEquals(body.trip_to_work2, { mode: "drive", legs: [], path: null });
    });
  }
});

Deno.test("housing: ignores a mode without any route, unless it is the only one", async () => {
  const noPath = () => down(404, '{"error":{"message":" No path found "}}');
  const answers = {
    [URLS.ignRoute]: noPath,
    [URLS.routing]: ({ params }: Call) =>
      params.mode === "bicycle" ? down(400, "too far") : seconds(600),
    [URLS.plan]: { itineraries: [METRO] },
  };
  await withServices(answers, async ({ calls }) => {
    const some = await get("housing", {
      ...HOUSING,
      modes1: "walk,transit",
      modes2: "bicycle,transit",
    });
    assertEquals([some.body.time_to_work1_minutes, some.body.time_to_work2_minutes], [20, 20]);
    // No route is an answer, not an outage.
    assertFalse(calls(URLS.routing).some((c) => c.params.mode === "walk"));
    const none = await get("housing", { ...HOUSING, modes1: "transit", modes2: "walk" });
    assertEquals(none.status, 404);
    assertStringIncludes(none.body.detail, "lieu 2");
  });
});

Deno.test("housing: does not hide an outage behind a working mode", async () => {
  const answers = { [URLS.routing]: () => down(500), [URLS.plan]: { itineraries: [METRO] } };
  await withServices(answers, async () => {
    assertEquals((await get("housing", { ...HOUSING, modes1: "bicycle,transit" })).status, 502);
  });
});
