import { describe, expect, it } from "vitest";
import {
  detailsToHousingUpdate,
  housingSearchRowToMarker,
  markerToRetestUpdate,
  travelInputsChanged,
  travelSettings,
  markerToHousingSearchInsert,
  savedToWorkplacesUpsert,
  workplacesRowToDefaultPoiGroups,
  workplacesRowToSaved,
  type HousingSearchRow,
  type WorkplacesRow,
} from "./sync";
import type { HousingMarker, NewHousing } from "./housing";
import { NO_DETAILS } from "./housing-details";
import type { SavedWorkplaces } from "./sync";

describe("workplacesRowToSaved", () => {
  it("maps a Postgres row to the app's SavedWorkplaces shape", () => {
    const row: WorkplacesRow = {
      user_id: "u1",
      address1: "1 rue A",
      address2: "2 rue B",
      minutes: 45,
      modes: ["transit", "walk"],
      default_poi_groups: ["sport", "health"],
      updated_at: "2026-07-11T00:00:00Z",
    };
    expect(workplacesRowToSaved(row)).toEqual({
      address1: "1 rue A",
      address2: "2 rue B",
      minutes: "45",
      modes: ["transit", "walk"],
      arriveAt: "09:00",
    });
  });
});

describe("workplacesRowToDefaultPoiGroups", () => {
  it("maps a Postgres row's default_poi_groups to PoiGroup[]", () => {
    const row: WorkplacesRow = {
      user_id: "u1",
      address1: "1 rue A",
      address2: "2 rue B",
      minutes: 45,
      modes: ["transit", "walk"],
      default_poi_groups: ["sport", "health"],
      updated_at: "2026-07-11T00:00:00Z",
    };
    expect(workplacesRowToDefaultPoiGroups(row)).toEqual(["sport", "health"]);
  });
});

describe("first names", () => {
  const base = {
    address1: "a",
    address2: "b",
    minutes: "30",
    modes: ["transit" as const],
    arriveAt: "09:00",
  };

  it("round-trips them, trimmed, and stores an empty one as null", () => {
    const row = savedToWorkplacesUpsert({ ...base, name1: " Léa ", name2: " " }, "u1");
    expect(row).toMatchObject({ name1: "Léa", name2: null });
    const saved = workplacesRowToSaved({ ...row, default_poi_groups: [], updated_at: "" });
    expect(saved.name1).toBe("Léa");
    expect(saved).not.toHaveProperty("name2");
  });

  it("does not make travel times outdated", () => {
    expect(travelInputsChanged(base, { ...base, name1: "Léa" })).toBe(false);
  });
});

describe("savedToWorkplacesUpsert", () => {
  it("maps SavedWorkplaces back to a Postgres upsert payload", () => {
    const saved: SavedWorkplaces = {
      address1: "1 rue A",
      address2: "2 rue B",
      minutes: "45",
      modes: ["transit", "walk"],
      arriveAt: "08:30",
    };
    expect(savedToWorkplacesUpsert(saved, "u1")).toEqual({
      user_id: "u1",
      name1: null,
      name2: null,
      address1: "1 rue A",
      address2: "2 rue B",
      minutes: 45,
      modes: ["transit", "walk"],
      arrive_at: "08:30",
      minutes2: null,
      modes2: null,
      arrive_at2: null,
    });
  });

});

describe("housingSearchRowToMarker", () => {
  it("maps a Postgres row to a HousingMarker with its id", () => {
    const row: HousingSearchRow = {
      id: "abc-123",
      user_id: "u1",
      resolved_address: "10 rue Test",
      lat: 48.85,
      lon: 2.35,
      in_zone: true,
      time_to_work1_minutes: 20,
      time_to_work2_minutes: 30,
      created_at: "2026-07-11T00:00:00Z",
    };
    expect(housingSearchRowToMarker(row)).toEqual({
      id: "abc-123",
      lat: 48.85,
      lon: 2.35,
      inZone: true,
      resolvedAddress: "10 rue Test",
      timeToWork1Minutes: 20,
      timeToWork2Minutes: 30,
      itineraries: [null, null],
      details: NO_DETAILS,
      isNew: false,
      locationMeters: null,
      placeTrips: {},
    });
  });

  it("reads the times to the person's own places", () => {
    const trips = { "48.9,2.3": { minutes: 12, mode: "walk" as const }, "48.8,2.3": null };
    const row = { id: "h1", created_at: "2026-07-11T00:00:00Z", place_trips: trips };
    expect(housingSearchRowToMarker(row as unknown as HousingSearchRow).placeTrips).toEqual(trips);
  });

  it("tells a new flat, never tested as one before", () => {
    const row = { id: "h1", created_at: "2026-07-11T00:00:00Z", is_new: true };
    expect(housingSearchRowToMarker(row as unknown as HousingSearchRow).isNew).toBe(true);
  });

  it("reads the housing's details and drops a link that is not a web link", () => {
    const row = {
      id: "h1",
      created_at: "2026-07-11T00:00:00Z",
      status: "visited",
      price: 1250,
      surface: 48.5,
      listing_url: "https://a.example/42",
      notes: "Lumineux",
    } as HousingSearchRow;
    expect(housingSearchRowToMarker(row).details).toEqual({
      status: "visited",
      price: 1250,
      surface: 48.5,
      listingUrl: "https://a.example/42",
      notes: "Lumineux",
    });
    const unsafe = { ...row, listing_url: "javascript:alert(1)" };
    expect(housingSearchRowToMarker(unsafe).details.listingUrl).toBeNull();
  });
});

describe("housing updates", () => {
  it("sends every detail, so a cleared field is erased", () => {
    expect(detailsToHousingUpdate({ ...NO_DETAILS, status: "applied", listingUrl: "https://a.example/" })).toEqual({
      status: "applied",
      price: null,
      surface: null,
      listing_url: "https://a.example/",
      notes: null,
    });
  });

  it("redates a retested housing without touching its details", () => {
    const update = markerToRetestUpdate({
      lat: 1,
      lon: 2,
      inZone: true,
      resolvedAddress: "1 rue A",
      timeToWork1Minutes: 5,
      timeToWork2Minutes: 6,
      itineraries: [null, null],
      details: NO_DETAILS,
      isNew: false,
      locationMeters: null,
      placeTrips: {},
    });
    expect(update).toEqual({
      resolved_address: "1 rue A",
      lat: 1,
      lon: 2,
      in_zone: true,
      time_to_work1_minutes: 5,
      time_to_work2_minutes: 6,
      trip1: null,
      trip2: null,
      location_meters: null,
      created_at: "now",
    });
  });
});

describe("markerToHousingSearchInsert", () => {
  it("maps a HousingMarker to a Postgres insert payload", () => {
    const marker: NewHousing = {
      lat: 48.85,
      lon: 2.35,
      inZone: true,
      resolvedAddress: "10 rue Test",
      timeToWork1Minutes: 20,
      timeToWork2Minutes: 30,
      itineraries: [null, null],
      details: { ...NO_DETAILS, price: 420_000, surface: 58, listingUrl: "https://a.fr/1" },
      isNew: true,
      locationMeters: 50,
      placeTrips: {},
    };
    expect(markerToHousingSearchInsert(marker, "u1")).toEqual({
      user_id: "u1",
      resolved_address: "10 rue Test",
      lat: 48.85,
      lon: 2.35,
      in_zone: true,
      time_to_work1_minutes: 20,
      time_to_work2_minutes: 30,
      trip1: null,
      trip2: null,
      status: null,
      price: 420_000,
      surface: 58,
      listing_url: "https://a.fr/1",
      notes: null,
      is_new: true,
      location_meters: 50,
    });
  });
});

describe("housingSearchRowToMarker outdated times", () => {
  const row: HousingSearchRow = {
    id: "h1",
    user_id: "u1",
    resolved_address: "1 rue A",
    lat: 1,
    lon: 2,
    in_zone: true,
    time_to_work1_minutes: 10,
    time_to_work2_minutes: 20,
    created_at: "2026-08-01T10:00:00Z",
  };

  it("flags a housing tested before the workplaces last changed", () => {
    expect(housingSearchRowToMarker(row, "2026-08-02T00:00:00+00:00").timesOutdated).toBe(true);
  });

  it("does not flag a housing tested after the workplaces last changed", () => {
    expect(housingSearchRowToMarker(row, "2026-07-31T00:00:00Z").timesOutdated).toBeUndefined();
  });
});

describe("savedToWorkplacesUpsert updated_at", () => {
  const saved: SavedWorkplaces = {
    address1: "A",
    address2: "B",
    minutes: "30",
    modes: ["walk"],
    arriveAt: "09:00",
  };

  it("only moves updated_at when addresses or modes changed", () => {
    expect(savedToWorkplacesUpsert(saved, "u1", false)).not.toHaveProperty("updated_at");
    expect(savedToWorkplacesUpsert(saved, "u1", true)).toHaveProperty("updated_at", "now");
  });
});

describe("travelInputsChanged", () => {
  const saved: SavedWorkplaces = {
    address1: "1 rue A",
    address2: "2 rue B",
    minutes: "30",
    modes: ["transit", "walk"],
    arriveAt: "09:00",
  };

  it("ignores the duration and the order of modes: travel times stay valid", () => {
    expect(travelInputsChanged(saved, { ...saved, minutes: "45", modes: ["walk", "transit"] })).toBe(false);
  });

  it("detects a changed address or mode", () => {
    expect(travelInputsChanged(saved, { ...saved, address2: "3 rue C" })).toBe(true);
    expect(travelInputsChanged(saved, { ...saved, modes: ["transit"] })).toBe(true);
    expect(travelInputsChanged(saved, { ...saved, modes: ["transit", "bicycle"] })).toBe(true);
  });
});

describe("per-workplace travel settings", () => {
  const row: WorkplacesRow = {
    user_id: "u1",
    address1: "A",
    address2: "B",
    minutes: 20,
    modes: ["bicycle"],
    minutes2: 45,
    modes2: ["transit"],
    default_poi_groups: [],
    updated_at: "2026-08-01T00:00:00Z",
  };
  const separate: SavedWorkplaces = {
    address1: "A",
    address2: "B",
    minutes: "20",
    modes: ["bicycle"],
    arriveAt: "09:00",
    settings2: { minutes: "45", modes: ["transit"], arriveAt: "09:00" },
  };

  it("round-trips the second workplace's settings", () => {
    expect(workplacesRowToSaved(row)).toEqual(separate);
    expect(savedToWorkplacesUpsert(separate, "u1")).toMatchObject({
      minutes: 20,
      modes: ["bicycle"],
      minutes2: 45,
      modes2: ["transit"],
    });
  });

  it("clears the second settings in the database when they are shared again", () => {
    const shared = { ...separate, settings2: undefined };
    expect(savedToWorkplacesUpsert(shared, "u1")).toMatchObject({ minutes2: null, modes2: null });
  });

  it("reads rows without second settings, or from before the migration, as shared", () => {
    expect(workplacesRowToSaved({ ...row, minutes2: null, modes2: null }).settings2).toBeUndefined();
    const old = { ...row };
    delete old.minutes2;
    delete old.modes2;
    expect(workplacesRowToSaved(old).settings2).toBeUndefined();
  });

  it("gives both workplaces the shared settings unless they are separate", () => {
    expect(travelSettings(separate)).toEqual([
      { minutes: "20", modes: ["bicycle"], arriveAt: "09:00" },
      { minutes: "45", modes: ["transit"], arriveAt: "09:00" },
    ]);
    const common = { minutes: "20", modes: ["bicycle"], arriveAt: "09:00" };
    expect(travelSettings({ ...separate, settings2: undefined })).toEqual([common, common]);
  });

  it("detects a mode changed for the second workplace only", () => {
    const changed = {
      ...separate,
      settings2: { ...separate.settings2!, modes: ["walk" as const] },
    };
    expect(travelInputsChanged(separate, changed)).toBe(true);
  });

  it("does not see a change when settings are separated without changing modes", () => {
    const shared = { ...separate, settings2: undefined };
    const split = {
      ...separate,
      settings2: { ...separate.settings2!, modes: ["bicycle" as const] },
    };
    expect(travelInputsChanged(shared, split)).toBe(false);
  });
});

describe("arrival times", () => {
  const base: SavedWorkplaces = {
    address1: "a",
    address2: "b",
    minutes: "30",
    modes: ["transit"],
    arriveAt: "09:00",
  };
  const settings2 = { minutes: "20", modes: ["transit" as const], arriveAt: "10:30" };

  it("round-trips each person's own", () => {
    const row = savedToWorkplacesUpsert({ ...base, settings2 }, "u1");
    expect(row).toMatchObject({ arrive_at: "09:00", arrive_at2: "10:30" });
    const saved = workplacesRowToSaved({ ...row, default_poi_groups: [], updated_at: "" });
    expect(travelSettings(saved).map((s) => s.arriveAt)).toEqual(["09:00", "10:30"]);
  });

  it("falls back to the first person's, for settings saved before there was one", () => {
    const row = savedToWorkplacesUpsert({ ...base, arriveAt: "08:00", settings2 }, "u1");
    const saved = workplacesRowToSaved({
      ...row,
      arrive_at2: null,
      default_poi_groups: [],
      updated_at: "",
    });
    expect(travelSettings(saved).map((s) => s.arriveAt)).toEqual(["08:00", "08:00"]);
  });

  it("makes travel times outdated, but only by public transport", () => {
    expect(travelInputsChanged(base, { ...base, arriveAt: "10:00" })).toBe(true);
    const walking = { ...base, modes: ["walk" as const] };
    expect(travelInputsChanged(walking, { ...walking, arriveAt: "10:00" })).toBe(false);
    expect(
      travelInputsChanged(
        { ...base, settings2 },
        { ...base, settings2: { ...settings2, arriveAt: "11:00" } }
      )
    ).toBe(true);
  });
});

describe("itineraries", () => {
  it("are saved with the housing and read back", () => {
    const drive = { mode: "drive" as const, legs: [] };
    const marker = {
      lat: 1,
      lon: 2,
      inZone: true,
      resolvedAddress: "a",
      timeToWork1Minutes: 1,
      timeToWork2Minutes: 2,
      itineraries: [drive, null] as HousingMarker["itineraries"],
      details: NO_DETAILS,
      isNew: false,
      locationMeters: null,
      placeTrips: {},
    };
    const row = markerToHousingSearchInsert(marker, "u1");
    expect(row).toMatchObject({ trip1: drive, trip2: null });
    expect(markerToRetestUpdate(marker)).toMatchObject({ trip1: drive, trip2: null });
    expect(
      housingSearchRowToMarker({ ...row, id: "h", created_at: "" } as HousingSearchRow).itineraries
    ).toEqual([drive, null]);
  });
});
