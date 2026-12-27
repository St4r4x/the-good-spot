import { describe, expect, it } from "vitest";
import {
  homeSummary,
  nextStep,
  priceText,
  detailsToForm,
  NO_DETAILS,
  parseDetailsForm,
  parseListingUrl,
  type HousingDetails,
} from "./housing-details";

const plain = (s: string) => s.replace(/\s/g, " ");

const FULL: HousingDetails = {
  status: "visit_planned",
  price: 1250,
  surface: 48.5,
  listingUrl: "https://annonces.example/42",
  notes: "3e sans ascenseur",
};

describe("priceText", () => {
  it("is in French format, when it is known", () => {
    expect(plain(priceText(FULL)!)).toBe("1 250 €");
    expect(plain(priceText(FULL, true)!)).toBe("1 250 € par mois");
    expect(priceText(NO_DETAILS)).toBeNull();
  });
});

describe("homeSummary", () => {
  it("lists what is known, in French format", () => {
    expect(plain(homeSummary(FULL, false, "Paris 9e"))).toBe("Paris 9e · 48,5 m²");
    expect(plain(homeSummary({ ...NO_DETAILS, surface: 35 }, true))).toBe("35 m² · Neuf");
  });

  it("is empty when nothing was filled in", () => {
    expect(homeSummary(NO_DETAILS, false, null)).toBe("");
  });
});

describe("parseListingUrl", () => {
  it("keeps web links and adds a missing scheme", () => {
    expect(parseListingUrl("https://a.example/x?y=1")).toBe("https://a.example/x?y=1");
    expect(parseListingUrl("  www.a.example/x ")).toBe("https://www.a.example/x");
  });

  it("rejects anything that is not a web link", () => {
    for (const bad of [
      "javascript:alert(1)",
      " JavaScript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,x",
      "file:///etc/passwd",
      "voir avec Paul",
      "Paul",
      "paul@a.example",
      "https://",
    ]) {
      expect(parseListingUrl(bad), bad).toBeNull();
    }
  });
});

describe("parseDetailsForm", () => {
  it("round-trips a full form", () => {
    expect(parseDetailsForm(detailsToForm(FULL))).toEqual({ details: FULL });
    // As it is written everywhere else.
    expect(detailsToForm({ ...FULL, price: 420_000 }).price.replace(/\s/g, " ")).toBe("420 000");
  });

  it("accepts French number formats", () => {
    const form = { ...detailsToForm(NO_DETAILS), price: "1 250", surface: "48,5" };
    expect(parseDetailsForm(form)).toEqual({
      details: { ...NO_DETAILS, price: 1250, surface: 48.5 },
    });
  });

  it("turns blank fields into nulls", () => {
    expect(
      parseDetailsForm({ status: "", price: " ", surface: "", listingUrl: "  ", notes: " \n " })
    ).toEqual({ details: NO_DETAILS });
  });

  it("explains an invalid link, price or surface", () => {
    const form = detailsToForm(FULL);
    expect(parseDetailsForm({ ...form, listingUrl: "javascript:alert(1)" })).toEqual({
      error: expect.stringMatching(/lien/i),
    });
    for (const price of ["-5", "abc", "12.5", "3000000000"]) {
      expect(parseDetailsForm({ ...form, price }), price).toEqual({
        error: expect.stringMatching(/montant/i),
      });
    }
    for (const surface of ["0", "-3", "abc", "0.01"]) {
      expect(parseDetailsForm({ ...form, surface }), surface).toEqual({
        error: expect.stringMatching(/surface/i),
      });
    }
  });
});

describe("nextStep", () => {
  it("goes on until the application is sent", () => {
    const labels = [null, "to_contact", "visit_planned", "visited"] as const;
    expect(labels.map((status) => nextStep(status)?.label)).toEqual([
      "À contacter",
      "Visite prévue",
      "Visité",
      "Dossier déposé",
    ]);
    expect(nextStep("applied")).toBeNull();
  });

  it("takes a rejected one back, from the start", () => {
    expect(nextStep("rejected")).toEqual({ status: null, label: "Reprendre" });
  });
});
