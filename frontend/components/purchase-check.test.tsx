// @vitest-environment jsdom
import { energyLabels, type EnergyLabel } from "@/lib/energy";
import { NO_DETAILS } from "@/lib/housing-details";
import { pricesAround, type AreaPrices } from "@/lib/prices";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PurchaseCheck } from "./purchase-check";

vi.mock("@/lib/prices", async (original) => ({
  ...(await original<typeof import("@/lib/prices")>()),
  pricesAround: vi.fn(),
}));
vi.mock("@/lib/energy", async (original) => ({
  ...(await original<typeof import("@/lib/energy")>()),
  energyLabels: vi.fn(),
}));

const AREA: AreaPrices = {
  from: "2024-07",
  until: "2026-06",
  trend: ["Ville-sur-Lac", 3],
  sizes: [0, 0, [1061, 1117, 1205, 12], 0, 0],
  offset: 20,
};
const label = (over: Partial<EnergyLabel> = {}): EnergyLabel => ({
  letter: "D",
  surface: 57.9,
  floor: 5,
  date: "2021-08",
  yearlyCost: 1260,
  ...over,
});

beforeEach(() => {
  vi.mocked(pricesAround).mockResolvedValue(AREA);
  vi.mocked(energyLabels).mockResolvedValue([label(), label({ letter: "C", surface: 30 })]);
});
afterEach(cleanup);

async function show(price: number | null, surface: number | null) {
  const housing = {
    lat: 48.8,
    lon: 2.25,
    inZone: true,
    resolvedAddress: "7 Rue du Lac",
    timeToWork1Minutes: 10,
    timeToWork2Minutes: 20,
    itineraries: [null, null] as [null, null],
    details: { ...NO_DETAILS, price, surface },
    placeTrips: {},
  };
  const { container } = render(<PurchaseCheck housing={housing} />);
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  // Numbers are written with narrow spaces.
  return () => container.textContent!.replace(/[\u00a0\u202f]/g, " ");
}

describe("PurchaseCheck, the price", () => {
  it("compares it with the sales around", async () => {
    const text = await show(720_000, 58);
    expect(text()).toContain("12 410 €/m²");
    expect(text()).toContain("11 % au-dessus des ventes voisines");
    expect(text()).toContain("La moitié des 30 ventes voisines, de taille semblable, est dans la partie foncée. Toutes sont à moins de 150 m, depuis juillet 2024.");
    expect(text()).toContain("Ville-sur-Lac : +3 % en un an.");
    expect(text()).toContain("jusqu'à juin 2026");
    const line = screen.getByRole("img");
    expect(line.getAttribute("aria-label")!.replace(/[\u00a0\u202f]/g, " ")).toBe(
      "La moitié des ventes voisines est entre 10 610 et 12 050 €/m²"
    );
  });

  it("gives the prices around before the one of the housing is known", async () => {
    const text = await show(null, 58);
    expect(text()).toContain("11 170 €/m² pour les ventes voisines");
    expect(text()).toContain("Ajoutez le prix plus bas pour comparer.");
  });

  it("asks for the surface, as small flats cost more", async () => {
    const text = await show(720_000, null);
    expect(text()).toContain("Ajoutez la surface plus bas pour comparer.");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("asks for both when nothing is known", async () => {
    expect((await show(null, null))()).toContain("Ajoutez le prix et la surface plus bas pour comparer.");
  });

  it("does not compare a rent with sales", async () => {
    const text = await show(1250, 58);
    expect(text()).toContain("Ce montant ressemble à un loyer");
    expect(text()).not.toContain("en dessous");
  });

  it("says when too few flats were sold", async () => {
    expect((await show(720_000, 120))()).toContain("Pas assez de ventes d'appartements de cette taille");
  });
});

describe("PurchaseCheck, the energy", () => {
  it("finds the label of a flat of this size", async () => {
    const text = await show(720_000, 58);
    expect(text()).toContain("D pour un 57,9 m² à cette adresse");
    expect(text()).toContain("5e étage, août 2021. Environ 1 260 € d'énergie par an.");
    expect(text()).toContain("Les 2 étiquettes connues à cette adresse : 1 C, 1 D.");
  });

  it("does not choose between several flats of this size", async () => {
    vi.mocked(energyLabels).mockResolvedValue([label(), label({ letter: "C" }), label({ letter: "G", surface: 20 })]);
    const text = await show(720_000, 58);
    expect(text()).toContain("C ou D : 2 logements de cette taille à cette adresse");
    expect(text()).not.toContain("étage");
  });

  it("gives the other labels when none is about this size", async () => {
    vi.mocked(energyLabels).mockResolvedValue([label({ surface: 30 })]);
    const text = await show(720_000, 58);
    expect(text()).toContain("Pas d'étiquette pour cette surface");
    expect(text()).toContain("La seule étiquette connue à cette adresse : 1 D.");
  });

  it("tells who gives the label when none is known", async () => {
    vi.mocked(energyLabels).mockResolvedValue([]);
    expect((await show(720_000, 58))()).toContain("Aucune étiquette connue à cette adresse");
  });
});

describe("PurchaseCheck, what is missing", () => {
  it("keeps one when the other cannot be loaded", async () => {
    vi.mocked(energyLabels).mockRejectedValue(new Error("HTTP 503"));
    const text = await show(720_000, 58);
    expect(text()).toContain("12 410 €/m²");
    expect(screen.getByRole("alert").textContent).toBe("Les étiquettes énergie n'ont pas pu être chargées.");
  });

  it("shows only what is known at the address, or nothing", async () => {
    vi.mocked(pricesAround).mockResolvedValue(null);
    const text = await show(720_000, 58);
    expect(text()).not.toContain("€/m²");
    expect(text()).not.toContain("DGFiP");
    expect(text()).toContain("ADEME");
    cleanup();
    vi.mocked(energyLabels).mockResolvedValue(null);
    expect((await show(720_000, 58))()).toBe("");
  });
});
