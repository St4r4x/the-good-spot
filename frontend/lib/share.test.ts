import { afterEach, describe, expect, it, vi } from "vitest";
import type { HousingMarker } from "./housing";
import { NO_DETAILS } from "./housing-details";
import { peopleOf } from "./people";
import { housingToShare, share } from "./share";

const housing = (over: Partial<HousingMarker> = {}): HousingMarker => ({
  id: "h1",
  lat: 1,
  lon: 2,
  inZone: true,
  resolvedAddress: "5 Rue Daguerre, 75014 Paris, France",
  timeToWork1Minutes: 22,
  timeToWork2Minutes: 19,
  itineraries: [null, null],
  details: { ...NO_DETAILS, price: 610_000, surface: 62, listingUrl: "https://annonces.example/42" },
  isNew: false,
  locationMeters: null,
  placeTrips: {},
  ...over,
});
const PEOPLE = peopleOf({ name1: "Léa", name2: "Karim" });
const textOf = (over?: Partial<HousingMarker>, isForRent = false) =>
  housingToShare(housing(over), PEOPLE, isForRent).text.replace(/[\u00a0\u202f]/g, " ");

describe("housingToShare", () => {
  it("says where it is, its price and both trips, with the link of its listing", () => {
    expect(textOf()).toBe("5 Rue Daguerre, Paris 14e\n610 000 € · 62 m²\nLéa : 22 min, Karim : 19 min");
    expect(housingToShare(housing(), PEOPLE, false).url).toBe("https://annonces.example/42");
  });

  it("leaves out what is not known, or not any more, and never the notes", () => {
    const details = { ...NO_DETAILS, notes: "Voisin bruyant" };
    expect(textOf({ details, timesOutdated: true })).toBe("5 Rue Daguerre, Paris 14e");
    expect(housingToShare(housing({ details }), PEOPLE, false)).not.toHaveProperty("url");
  });

  it("does not promise the times from the centre of a town", () => {
    const text = textOf({ resolvedAddress: "7 Rue du Lac, 92999 Ville-sur-Lac, France", locationMeters: 1000 });
    expect(text).toContain("Centre de Ville-sur-Lac\n");
    expect(text).toContain("Léa : environ 22 min, Karim : environ 19 min");
  });

  it("says that a price is a rent", () => {
    expect(textOf({}, true)).toContain("610 000 € par mois");
  });
});

describe("share", () => {
  afterEach(() => vi.unstubAllGlobals());
  const DATA = { text: "5 Rue Daguerre", url: "https://annonces.example/42" };

  it("opens what the phone shares with", async () => {
    const opened = vi.fn(async () => {});
    vi.stubGlobal("navigator", { share: opened });
    expect(await share(DATA)).toBe("shared");
    expect(opened).toHaveBeenCalledWith(DATA);
  });

  it("is not a problem when they change their mind", async () => {
    vi.stubGlobal("navigator", { share: () => Promise.reject(new DOMException("", "AbortError")) });
    expect(await share(DATA)).toBe("shared");
  });

  it("copies it otherwise", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await share(DATA)).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("5 Rue Daguerre\nhttps://annonces.example/42");
    vi.stubGlobal("navigator", {});
    expect(await share(DATA)).toBe("failed");
  });
});
