import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Poi } from "./api";
import { mapsLink, placeDetails } from "./place-details";
import { loadPlacesFile } from "./places";

vi.mock("./places", () => ({ loadPlacesFile: vi.fn() }));

const poi = (over: Partial<Poi> = {}): Poi => ({
  lat: 48.85,
  lon: 2.35,
  name: "Le Lac",
  group: "catering",
  ...over,
});

describe("placeDetails", () => {
  beforeEach(() => {
    vi.mocked(loadPlacesFile).mockReset();
  });

  it("finds a place by its position, in the file of its type", async () => {
    vi.mocked(loadPlacesFile).mockResolvedValue({ "48.85,2.35": { phone: "01 02 03 04 05" } });
    expect(await placeDetails(poi())).toEqual({ phone: "01 02 03 04 05" });
    expect(loadPlacesFile).toHaveBeenCalledWith("details-catering");
    expect(await placeDetails(poi({ lat: 48.86 }))).toEqual({});
  });

  it("knows nothing when the file does not load, or for the types without one", async () => {
    vi.mocked(loadPlacesFile).mockRejectedValue(new Error("404"));
    expect(await placeDetails(poi())).toEqual({});
    vi.mocked(loadPlacesFile).mockClear();
    expect(await placeDetails(poi({ group: "public_transport" }))).toEqual({});
    expect(await placeDetails(poi({ group: "school" }))).toEqual({});
    expect(loadPlacesFile).not.toHaveBeenCalled();
  });
});

describe("mapsLink", () => {
  it("looks for the name and the address, around the place", () => {
    expect(mapsLink(poi({ name: "Chez L'Ami / Bar" }), "12 Rue du Lac")).toEqual({
      label: "Avis et photos",
      url: "https://www.google.com/maps/search/Chez%20L'Ami%20%2F%20Bar%2C%2012%20Rue%20du%20Lac/@48.85,2.35,17z",
    });
    expect(mapsLink(poi())?.url).toBe("https://www.google.com/maps/search/Le%20Lac/@48.85,2.35,17z");
  });

  it("shows where it is without a name, and nothing for a bus stop", () => {
    expect(mapsLink(poi({ name: null, group: "playground" }))).toEqual({
      label: "Voir sur Google Maps",
      url: "https://www.google.com/maps/search/?api=1&query=48.85%2C2.35",
    });
    expect(mapsLink(poi({ group: "public_transport" }))).toBeNull();
  });
});
