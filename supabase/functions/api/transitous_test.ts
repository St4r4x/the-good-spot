import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { URLS, withServices } from "./testing.ts";
import { arrivalInstant, fetchTrip, fetchZone, referenceDay } from "./transitous.ts";
import { type MultiPolygon, reachOnFoot, type Stop, zoneOf } from "./zone.ts";

const HOME: [number, number] = [48.8795, 2.3275];
const WORK: [number, number] = [48.855, 2.359];
const TUESDAY = "2027-01-05";

Deno.test("the reference day is an ordinary Tuesday", () => {
  for (
    const [today, expected] of [
      ["2027-01-13", "2027-01-19"],
      // Never today, whose timetable may already be under way.
      ["2027-01-12", "2027-01-19"],
      // Christmas week, then 1 January.
      ["2026-12-26", "2027-01-05"],
      // 14 July 2026 is a Tuesday.
      ["2026-07-10", "2026-07-21"],
    ]
  ) assertEquals(referenceDay(today), expected);
});

Deno.test("arrival times follow Paris in winter and in summer", () => {
  assertEquals(arrivalInstant("09:00", "2027-01-05"), "2027-01-05T08:00:00Z");
  assertEquals(arrivalInstant("09:00", "2027-07-06"), "2027-07-06T07:00:00Z");
  assertEquals(arrivalInstant("00:05", "2027-01-05", 10), "2027-01-04T22:55:00Z");
});

// Even-odd rule over every ring, so holes are left out.
function contains(zone: MultiPolygon, lon: number, lat: number): boolean {
  let isInside = false;
  for (const ring of zone.coordinates.flat()) {
    for (let i = 1; i < ring.length; i++) {
      const [[x1, y1], [x2, y2]] = [ring[i - 1], ring[i]];
      if (y1 > lat !== y2 > lat && lon < x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1)) {
        isInside = !isInside;
      }
    }
  }
  return isInside;
}
const stop = (lat: number, lon: number, duration: number): Stop => ({
  place: { lat, lon },
  duration,
});
function build(stops: Stop[], minutes: number) {
  const circles = reachOnFoot(WORK, minutes);
  circles.add(stops);
  return zoneOf(circles);
}

Deno.test("a zone reaches what is left to walk around each stop", () => {
  // 20 minutes to a stop about 5 km north, so 10 left: 600 m around it.
  const zone = build([stop(48.9, 2.359, 20)], 30);
  assert(contains(zone, 2.359, 48.9 + 0.005));
  assertFalse(contains(zone, 2.359, 48.9 + 0.006));
  // Around the workplace itself, on foot.
  assert(contains(zone, 2.359, 48.855 + 0.015));
  // In between, there is nowhere to get off.
  assertFalse(contains(zone, 2.359, 48.882));
});

Deno.test("nobody walks more than 15 minutes from a stop", () => {
  const zone = build([stop(48.95, 2.359, 5)], 60);
  assert(contains(zone, 2.359, 48.95 + 0.0078));
  assertFalse(contains(zone, 2.359, 48.95 + 0.0086));
});

Deno.test("without any stop, a zone is the walk from the workplace", () => {
  const zone = build([stop(48.9, 2.359, 10)], 10);
  assertEquals(zone.coordinates.length, 1);
  assertEquals(zone.coordinates[0].length, 1);
  assert(contains(zone, 2.359, 48.855 + 0.005));
  assertFalse(contains(zone, 2.359, 48.855 + 0.006));
  const [first, last] = [zone.coordinates[0][0][0], zone.coordinates[0][0].at(-1)];
  assertEquals(first, last);
});

Deno.test("a zone is quick to compute and light to send", () => {
  // About a 60 minute zone around La Défense: 23,000 stops, twice.
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stops = Array.from(
    { length: 46_000 },
    () => stop(48.65 + random() * 0.45, 2 + random() * 0.7, Math.floor(20 + random() * 40)),
  );
  const start = performance.now();
  const zone = build(stops, 60);
  // A function has 2 seconds of computing, on a slower machine than this one.
  assert(performance.now() - start < 1000);
  assert(JSON.stringify(zone).length < 250_000, `${JSON.stringify(zone).length}`);
});

Deno.test("a zone keeps the best of two arrival times", async () => {
  const answers = {
    [URLS.stops]: ({ params }: { params: Record<string, string> }) => ({
      all: [stop(48.9, 2.359, params.time.includes("08:00") ? 29 : 20)],
    }),
  };
  await withServices(answers, async ({ calls }) => {
    assert(contains(await fetchZone(WORK, 30, "09:00", TUESDAY), 2.359, 48.9 + 0.005));
    const asked = calls(URLS.stops);
    assertEquals(asked.map((c) => c.params.time).sort(), [
      "2027-01-05T07:50:00Z",
      "2027-01-05T08:00:00Z",
    ]);
    const { one, maxTravelTime, arriveBy } = asked[0].params;
    assertEquals([one, maxTravelTime, arriveBy], ["48.855,2.359", "30", "true"]);
    // Their terms: say who calls and how to reach them.
    assertStringIncludes(asked[0].headers.get("user-agent")!, "github.com/St4r4x/the-good-spot");
  });
});

Deno.test("a call refused for coming too fast is made again", async () => {
  let refusals = 1;
  const answers = {
    [URLS.stops]: () => refusals-- > 0 ? new Response("", { status: 429 }) : { all: [] },
  };
  await withServices(answers, async ({ calls }) => {
    assertEquals((await fetchZone(WORK, 30, "09:00", TUESDAY)).coordinates.length, 1);
    const times = calls(URLS.stops).map((c) => c.params.time).sort();
    assertEquals([times.length, new Set(times).size], [3, 2]);
    // The refused one was not served, so it does not count twice.
    assertEquals(calls(URLS.quota).map((c) => c.body.p_cost), [2]);
  });
});

const walk = (start: string, end: string, duration: number, to = "END") => ({
  mode: "WALK",
  startTime: `2027-01-05T${start}:00Z`,
  endTime: `2027-01-05T${end}:00Z`,
  duration,
  from: { name: "START" },
  to: { name: to },
});
const ride = (start: string, end: string, duration: number, leg: object = {}) => ({
  mode: "SUBWAY",
  startTime: `2027-01-05T${start}:00Z`,
  endTime: `2027-01-05T${end}:00Z`,
  duration,
  from: { name: "Liège" },
  to: { name: "Champs-Élysées - Clemenceau" },
  tripTo: { name: "Châtillon - Montrouge" },
  headsign: "Châtillon - Montrouge",
  routeShortName: "13",
  routeColor: "6ec4e8",
  routeTextColor: "000000",
  ...leg,
});
type Leg = ReturnType<typeof walk> | ReturnType<typeof ride>;
const itinerary = (minutes: number, legs: Leg[], transfers = 0) => ({
  duration: minutes * 60,
  startTime: legs[0].startTime,
  endTime: legs.at(-1)!.endTime,
  transfers,
  legs,
});
async function trip(itineraries: object[], direct?: object[]) {
  let result: Awaited<ReturnType<typeof fetchTrip>> = null;
  await withServices({ [URLS.plan]: { itineraries, direct } }, async ({ calls }) => {
    result = await fetchTrip(HOME, WORK, "09:00", TUESDAY);
    const { fromPlace, toPlace, time, arriveBy } = calls(URLS.plan)[0].params;
    assertEquals([fromPlace, toPlace], ["48.8795,2.3275", "48.855,2.359"]);
    assertEquals([time, arriveBy], ["2027-01-05T08:00:00Z", "true"]);
  });
  // Assigned in a callback, which TypeScript does not follow.
  return result as Awaited<ReturnType<typeof fetchTrip>>;
}
const firstLeg = async (...args: Parameters<typeof trip>) =>
  (await trip(...args))!.trip.legs[0] as Record<string, unknown>;

Deno.test("a trip describes each step in Paris time", async () => {
  const legs = [
    walk("07:31", "07:33", 120, "Liège"),
    ride("07:33", "07:38", 300),
    walk("07:38", "07:41", 180, "Champs-Élysées - Clemenceau"),
    ride("07:43", "07:49", 360, { routeShortName: "1" }),
    walk("07:49", "07:52", 180),
  ];
  const metro = {
    kind: "metro",
    line: "13",
    color: "6ec4e8",
    text_color: "000000",
    direction: "Châtillon - Montrouge",
    from: "Liège",
    to: "Champs-Élysées - Clemenceau",
    minutes: 5,
    wait_minutes: 0,
    path: null,
  };
  assertEquals(await trip([itinerary(21, legs, 1)]), {
    seconds: 1260,
    trip: {
      mode: "transit",
      departure: "08:31",
      arrival: "08:52",
      transfers: 1,
      legs: [
        { kind: "walk", minutes: 2, to: "Liège", path: null },
        metro,
        { kind: "walk", minutes: 3, to: "Champs-Élysées - Clemenceau", path: null },
        { ...metro, line: "1", minutes: 6, wait_minutes: 2 },
        { kind: "walk", minutes: 3, to: null, path: null },
      ],
    },
  });
});

Deno.test("a trip names the kind of line", async () => {
  for (
    const [mode, routeShortName, kind] of [
      ["REGIONAL_RAIL", "A", "rer"],
      ["REGIONAL_RAIL", "L", "train"],
      ["TRAM", "T3a", "tram"],
      ["BUS", "92", "bus"],
      ["AERIAL_LIFT", "C1", "cable"],
      ["SOMETHING_NEW", "9", "other"],
    ]
  ) {
    const leg = await firstLeg([
      itinerary(5, [ride("07:33", "07:38", 300, { mode, routeShortName })]),
    ]);
    assertEquals(leg.kind, kind);
  }
});

Deno.test("a trip gives the terminus instead of a mission code", async () => {
  const leg = { headsign: "VONY", tripTo: { name: "Tournan" } };
  const { direction } = await firstLeg([itinerary(5, [ride("07:33", "07:38", 300, leg)])]);
  assertEquals(direction, "Tournan");
});

Deno.test("a trip leaves out what is missing or takes no time", async () => {
  const unknown = {
    routeColor: undefined,
    routeTextColor: "",
    headsign: undefined,
    tripTo: undefined,
    routeShortName: "",
  };
  const legs = [walk("07:33", "07:33", 0, "Liège"), ride("07:33", "07:38", 300, unknown)];
  const result = await trip([itinerary(5, legs)]);
  assertEquals(result!.trip.legs.length, 1);
  const { line, color, text_color, direction } = await firstLeg([itinerary(5, legs)]);
  assertEquals([line, color, text_color, direction], [null, null, null, null]);
});

Deno.test("a trip is the shortest, then the simplest", async () => {
  const option = (routeShortName: string, minutes: number, transfers: number) =>
    itinerary(minutes, [ride("07:20", "07:50", 1800, { routeShortName })], transfers);
  const options = [option("slow", 30, 0), option("changes", 25, 2), option("simple", 25, 1)];
  assertEquals((await firstLeg(options)).line, "simple");
});

Deno.test("a trip that arrives long before is a last resort", async () => {
  const early = itinerary(10, [ride("05:00", "05:10", 600, { routeShortName: "night" })]);
  const usual = itinerary(30, [ride("07:20", "07:50", 1800, { routeShortName: "day" })]);
  assertEquals((await firstLeg([early, usual])).line, "day");
  assertEquals((await firstLeg([early])).line, "night");
});

Deno.test("people walk when it is as fast", async () => {
  const onFoot = itinerary(8, [walk("07:52", "08:00", 480)]);
  const result = await trip([itinerary(8, [ride("07:40", "07:48", 480)])], [onFoot]);
  assertEquals(result, { seconds: 480, trip: { mode: "walk", legs: [], path: null } });
});

Deno.test("a trip says where each step goes", async () => {
  const path = (points: string) => ({ legGeometry: { points, precision: 7, length: 2 } });
  const legs = [
    { ...walk("07:31", "07:33", 120, "Liège"), ...path("on foot") },
    ride("07:33", "07:38", 300, path("by metro")),
  ];
  const result = await trip([itinerary(7, legs)]);
  assertEquals((result!.trip.legs as { path: unknown }[]).map((leg) => leg.path), [
    { points: "on foot", precision: 7 },
    { points: "by metro", precision: 7 },
  ]);
  const onFoot = itinerary(8, [{ ...walk("07:52", "08:00", 480), ...path("all the way") }]);
  assertEquals((await trip([], [onFoot]))!.trip.path, { points: "all the way", precision: 7 });
});

Deno.test("a trip too long to be saved goes without its outline", async () => {
  // The database refuses more than 20,000 characters, with the escaped ones.
  const legs = [
    ride("07:33", "07:38", 300, { legGeometry: { points: "\\".repeat(9_000), precision: 7 } }),
  ];
  const leg = await firstLeg([itinerary(5, legs)]);
  assertEquals([leg.line, leg.path], ["13", null]);
});

Deno.test("there may be no trip at all", async () => {
  assertEquals(await trip([]), null);
});
