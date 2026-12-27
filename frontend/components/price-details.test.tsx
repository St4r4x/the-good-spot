// @vitest-environment jsdom
import { energyLabels, type EnergyLabel } from "@/lib/energy";
import type { Goal } from "@/lib/goal";
import { pricesAround, type AreaPrices } from "@/lib/prices";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { housing, textOf } from "./housing-fixtures";
import { PriceDetails } from "./price-details";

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

const NEW_AREA: AreaPrices = {
  ...AREA,
  trend: null,
  sizes: [0, 0, [1240, 1300, 1390, 80], 0, 0],
};

beforeEach(() => {
  vi.mocked(pricesAround).mockImplementation(async (_, market) => (market === "new" ? NEW_AREA : AREA));
  vi.mocked(energyLabels).mockReset().mockResolvedValue([label(), label({ letter: "C", surface: 30 })]);
});
afterEach(cleanup);

const onSaveIsNew = vi.fn();

async function show(
  price: number | null,
  surface: number | null,
  {
    isNew = false,
    isSaved = true,
    locationMeters = null as number | null,
    goal = null as Goal | null,
  } = {}
) {
  onSaveIsNew.mockReset().mockResolvedValue(isSaved);
  const { container } = render(
    <PriceDetails
      housing={housing("a", { price, surface }, { isNew, locationMeters })}
      goal={goal}
      draft={{}}
      onDraft={() => {}}
      onSaveDetails={async () => true}
      onSaveIsNew={onSaveIsNew}
    />
  );
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  return () => textOf(container);
}

describe("PriceDetails, the price", () => {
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
    expect(text()).toContain("Ajoutez le prix pour comparer.");
  });

  it("asks for the surface, as small flats cost more", async () => {
    const text = await show(720_000, null);
    expect(text()).toContain("Ajoutez la surface pour comparer.");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("asks for both when nothing is known", async () => {
    expect((await show(null, null))()).toContain("Ajoutez le prix et la surface pour comparer.");
  });

  it("does not compare a rent with sales", async () => {
    const text = await show(1250, 58);
    expect(text()).toContain("Ce montant ressemble à un loyer");
    expect(text()).not.toContain("en dessous");
  });

  it("does not compare it with the centre of the town when only the town is known", async () => {
    vi.mocked(pricesAround).mockClear();
    const text = await show(720_000, 58, { locationMeters: 1000 });
    expect(text()).toContain("12 410 €/m²");
    expect(text()).toContain("Précisez le lieu sur la fiche pour comparer");
    expect(pricesAround).not.toHaveBeenCalled();
  });

  it("says when too few flats were sold", async () => {
    expect((await show(720_000, 120))()).toContain("Pas assez de ventes d'appartements de cette taille");
  });
});

describe("PriceDetails, the energy", () => {
  it("does not take the labels of the nearest building for the ones of the flat", async () => {
    const text = await show(720_000, 58, { locationMeters: 50 });
    expect(energyLabels).not.toHaveBeenCalled();
    expect(text()).toContain("Précisez l'adresse sur la fiche");
    expect(text()).not.toContain("ADEME");
  });

  it("finds the label of a flat of this size", async () => {
    const text = await show(720_000, 58);
    expect(text()).toContain("D pour un 57,9 m² à cette adresse");
    expect(text()).toContain("5e étage, août 2021. Environ 1 260 € d'énergie par an.");
    expect(text()).toContain("Les 2 étiquettes connues à cette adresse : 1 C, 1 D.");
  });

  it("does not choose between several flats of this size", async () => {
    vi.mocked(energyLabels).mockReset().mockResolvedValue([label(), label({ letter: "C" }), label({ letter: "G", surface: 20 })]);
    const text = await show(720_000, 58);
    expect(text()).toContain("C ou D : 2 logements de cette taille à cette adresse");
    expect(text()).not.toContain("étage");
  });

  it("gives the other labels when none is about this size", async () => {
    vi.mocked(energyLabels).mockReset().mockResolvedValue([label({ surface: 30 })]);
    const text = await show(720_000, 58);
    expect(text()).toContain("Pas d'étiquette pour cette surface");
    expect(text()).toContain("La seule étiquette connue à cette adresse : 1 D.");
  });

  it("tells who gives the label when none is known", async () => {
    vi.mocked(energyLabels).mockReset().mockResolvedValue([]);
    expect((await show(720_000, 58))()).toContain("Aucune étiquette connue à cette adresse");
  });
});

describe("PriceDetails, what is missing", () => {
  it("keeps one when the other cannot be loaded", async () => {
    vi.mocked(energyLabels).mockRejectedValue(new Error("HTTP 503"));
    const text = await show(720_000, 58);
    expect(text()).toContain("12 410 €/m²");
    expect(screen.getByRole("alert").textContent).toBe("Les étiquettes énergie n'ont pas pu être chargées.");
  });

  it("shows only what is known at the address, or says that nothing is", async () => {
    vi.mocked(pricesAround).mockResolvedValue(null);
    const text = await show(720_000, 58);
    expect(text()).not.toContain("€/m²");
    expect(text()).not.toContain("DGFiP");
    expect(text()).toContain("ADEME");
    cleanup();
    vi.mocked(energyLabels).mockReset().mockResolvedValue(null);
    expect((await show(720_000, 58))()).toContain("ne sont pas connus à cette adresse");
  });
});

describe("PriceDetails, a new flat", () => {
  it("compares it with the new ones, then tells what the old ones cost", async () => {
    const text = await show(778_000, 58, { isNew: true });
    expect(text()).toContain("13 410 €/m²");
    expect(text()).toContain("3 % au-dessus des ventes neuves voisines");
    expect(text()).toContain("La moitié des 30 ventes neuves voisines, de taille semblable");
    expect(text()).toContain("à moins de 850 m");
    expect(text()).toContain("À côté, l'ancien se vend 11 170 €/m². Le neuf coûte ici 16 % de plus.");
    expect(text()).not.toContain("en un an");
    expect(text()).toContain("TVA comprise");
  });

  it("still tells what the old ones cost when too few new ones were sold", async () => {
    vi.mocked(pricesAround).mockImplementation(async (_, market) =>
      market === "new" ? { ...NEW_AREA, sizes: [] } : AREA
    );
    const text = await show(778_000, 58, { isNew: true });
    expect(text()).toContain("Pas assez de ventes d'appartements neufs de cette taille à moins de 3 km");
    expect(text()).toContain("À côté, l'ancien se vend 11 170 €/m².");
    expect(text()).not.toContain("Le neuf coûte ici");
  });

  it("has no energy label yet", async () => {
    const text = await show(778_000, 58, { isNew: true });
    expect(text()).toContain("Étiquette connue à la livraison");
    expect(text()).not.toContain("à cette adresse");
  });

  it("is chosen in the sheet", async () => {
    await show(720_000, 58);
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "Ancien" }).checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Neuf" }));
    expect(onSaveIsNew).toHaveBeenCalledWith(true);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("says when the choice could not be saved", async () => {
    await show(720_000, 58, { isSaved: false });
    fireEvent.click(screen.getByRole("radio", { name: "Neuf" }));
    expect((await screen.findByRole("alert")).textContent).toContain("n'a pas pu être enregistré");
  });
});

describe("PriceDetails, for those who rent", () => {
  it("gives the rent by m² and the energy, without any sale", async () => {
    vi.mocked(pricesAround).mockClear();
    const text = await show(1450, 38, { goal: "rent", isNew: true });
    expect(text()).toContain("38,2 €/m² par mois");
    expect(text()).toContain("Les 2 étiquettes connues à cette adresse");
    expect(text()).not.toMatch(/vente|vendeur|Neuf|livraison/);
    expect(pricesAround).not.toHaveBeenCalled();
  });

  it("tells who gives the label when none is known", async () => {
    vi.mocked(energyLabels).mockResolvedValue([]);
    const text = await show(null, 38, { goal: "rent" });
    expect(text()).toContain("Le propriétaire doit vous la donner.");
    expect(text()).not.toContain("Loyer au m²");
  });
});
