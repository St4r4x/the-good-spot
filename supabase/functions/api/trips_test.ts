import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Call, get, URLS, withServices } from "./testing.ts";

const HOME = "48.85,2.35";
const TRIP = { homes: HOME, places: "48.86,2.36" };
const walk = (duration: number) => ({ [URLS.ignRoute]: { duration } });
const ride = (minutes: number, mode = "SUBWAY") => {
  const end = Date.parse("2027-01-05T18:00:00Z");
  const leg = {
    mode,
    startTime: new Date(end - minutes * 60_000).toISOString(),
    endTime: new Date(end).toISOString(),
    duration: minutes * 60,
    from: { name: "A" },
    to: { name: "B" },
  };
  const itinerary = { ...leg, transfers: 0, legs: [leg] };
  return {
    [URLS.plan]: mode === "WALK"
      ? { itineraries: [], direct: [itinerary] }
      : { itineraries: [itinerary] },
  };
};
const noPath = () => new Response('{"error":{"message":" No path found "}}', { status: 404 });
const down = () => new Response("", { status: 503 });

Deno.test("place: finds the address", async () => {
  await withServices({}, async ({ calls }) => {
    const { status, body } = await get("place", { address: "10 rue de Rivoli" });
    assertEquals(status, 200);
    assertEquals(body, {
      resolved_address: "10 Rue de Rivoli, 75004 Paris",
      lat: 48.855,
      lon: 2.359,
    });
    assertEquals(calls(URLS.quota).map((c) => c.body.p_cost), [1]);
  });
});

Deno.test("trips: on foot when it is close, without asking for a timetable", async () => {
  await withServices(walk(20.4), async ({ calls }) => {
    const { body } = await get("trips", TRIP);
    assertEquals(body, { trips: [{ home: 0, place: 0, trip: { minutes: 20, mode: "walk" } }] });
    const { params } = calls(URLS.ignRoute)[0];
    assertEquals([params.start, params.end], ["2.35,48.85", "2.36,48.86"]);
    assertEquals(params.profile, "pedestrian");
    assertEquals(calls(URLS.plan), []);
  });
});

Deno.test("trips: further, by public transport in the evening", async () => {
  await withServices({ ...walk(41), ...ride(25) }, async ({ calls }) => {
    const { body } = await get("trips", TRIP);
    assertEquals(body.trips[0].trip, { minutes: 25, mode: "transit" });
    // 19:00 in Paris is an hour earlier in UTC in winter, two in summer.
    assert(["17:00:00Z", "18:00:00Z"].includes(calls(URLS.plan)[0].params.time.slice(11)));
  });
});

Deno.test("trips: on foot all the same when nothing is faster", async () => {
  const onFoot = { minutes: 24, mode: "walk" };
  for (
    const answers of [ride(24), ride(30), ride(24, "WALK"), { [URLS.plan]: { itineraries: [] } }]
  ) {
    await withServices({ ...walk(24), ...answers }, async () => {
      assertEquals((await get("trips", TRIP)).body.trips[0].trip, onFoot);
    });
  }
});

Deno.test("trips: says when there is no route, and leaves out what nobody could tell", async () => {
  const nowhere = { [URLS.ignRoute]: noPath, [URLS.plan]: { itineraries: [] } };
  await withServices(nowhere, async () => {
    assertEquals((await get("trips", TRIP)).body, { trips: [{ home: 0, place: 0, trip: null }] });
  });
  // A long walk is not the answer when the timetable is only out of reach for now.
  const outage = { ...walk(50), [URLS.plan]: down, [URLS.routing]: down };
  await withServices(outage, async () => {
    const { status, body } = await get("trips", TRIP);
    assertEquals([status, body], [200, { trips: [] }]);
  });
});

Deno.test("trips: from each home to each place, a few at a time", async () => {
  let current = 0;
  let most = 0;
  const lon = (text: string) => Number(text.split(",")[0]);
  const slow = async ({ params }: Call) => {
    most = Math.max(most, ++current);
    await new Promise((resolve) => setTimeout(resolve, 1));
    current--;
    return { duration: Math.round(lon(params.start) + lon(params.end)) };
  };
  const homes = "48,1;48,2;48,3;48,4";
  const places = "49,5;49,6;49,7;49,8;49,9";
  await withServices({ [URLS.ignRoute]: slow }, async ({ calls }) => {
    const { body } = await get("trips", { homes, places });
    assertEquals(body.trips.length, 20);
    for (const { home, place, trip } of body.trips) {
      assertEquals(trip.minutes, home + 1 + place + 5);
    }
    assertEquals(calls(URLS.quota).map((c) => c.body.p_cost), [10]);
    assert(most <= 4, `${most} at the same time`);
  });
});

Deno.test("place and trips: reject invalid requests before calling anyone", async () => {
  await withServices({}, async ({ calls }) => {
    const invalid: [string, Record<string, string>][] = [
      ["place", {}],
      ["place", { address: " " }],
      ["trips", { homes: HOME }],
      ["trips", { places: HOME }],
      ["trips", { homes: HOME, places: "48.8" }],
      ["trips", { homes: HOME, places: "48.8,2.3,4" }],
      ["trips", { homes: HOME, places: "48.8,2.3;" }],
      ["trips", { homes: HOME, places: "north,2.3" }],
      ["trips", { homes: Array(21).fill(HOME).join(";"), places: HOME }],
    ];
    for (const [path, params] of invalid) {
      const { status, body } = await get(path, params);
      assertEquals(status, 400, JSON.stringify([path, params]));
      assertEquals(typeof body.detail, "string");
    }
    assertEquals(calls(URLS.geocode).length + calls(URLS.quota).length, 0);
    assertEquals((await get("trips", TRIP, "Bearer x")).status, 401);
  });
});

Deno.test("trips: count in the daily limit, and are never logged", async () => {
  await withServices({ [URLS.quota]: () => Response.json(false) }, async ({ calls }) => {
    assertEquals((await get("trips", TRIP)).status, 429);
    assertEquals(calls(URLS.ignRoute), []);
  });
  await withServices({ [URLS.ignRoute]: down, [URLS.routing]: down }, async ({ logs }) => {
    await get("trips", TRIP);
    assertStringIncludes(logs.join(), "walk");
    assertEquals(/48\.8|2\.3/.test(logs.join()), false, logs.join());
  });
});
