// @vitest-environment jsdom
import { aidPlace } from "@/lib/aids";
import type { BuyerAnswers, SavedAnswers } from "@/lib/buyer";
import { energyLabels, type EnergyLabel } from "@/lib/energy";
import { NO_DETAILS } from "@/lib/housing-details";
import { pricesAround, type AreaPrices } from "@/lib/prices";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PurchaseCheck } from "./purchase-check";

vi.mock("@/lib/prices", async (original) => ({
  ...(await original<typeof import("@/lib/prices")>()),
  pricesAround: vi.fn(),
}));
vi.mock("@/lib/aids", async (original) => ({
  ...(await original<typeof import("@/lib/aids")>()),
  aidPlace: vi.fn(),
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
const COUPLE: BuyerAnswers = {
  people: 2,
  lastOwned: "over_10_years",
  isExempt: false,
  income: 55_000,
  isPrivateEmployee: true,
  isSocialTenant: false,
};

beforeEach(() => {
  vi.mocked(pricesAround).mockImplementation(async (_, market) => (market === "new" ? NEW_AREA : AREA));
  vi.mocked(aidPlace).mockResolvedValue({ zone: "Abis", districtMeters: 1676 });
  vi.mocked(energyLabels).mockResolvedValue([label(), label({ letter: "C", surface: 30 })]);
});
afterEach(cleanup);

type Options = { isNew?: boolean; answers?: SavedAnswers; isSaved?: boolean };

const onSave = vi.fn();
const onSaveIsNew = vi.fn();

async function show(
  price: number | null,
  surface: number | null,
  { isNew = false, answers = "none", isSaved = true }: Options = {}
) {
  onSave.mockReset().mockResolvedValue(isSaved);
  onSaveIsNew.mockReset().mockResolvedValue(isSaved);
  const housing = {
    lat: 48.8,
    lon: 2.25,
    inZone: true,
    resolvedAddress: "7 Rue du Lac",
    timeToWork1Minutes: 10,
    timeToWork2Minutes: 20,
    itineraries: [null, null] as [null, null],
    details: { ...NO_DETAILS, price, surface },
    isNew,
    placeTrips: {},
  };
  const { container } = render(
    <PurchaseCheck housing={housing} buyer={{ answers, onSave }} onSaveIsNew={onSaveIsNew} />
  );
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
    vi.mocked(aidPlace).mockResolvedValue(null);
    const text = await show(720_000, 58);
    expect(text()).not.toContain("€/m²");
    expect(text()).not.toContain("DGFiP");
    expect(text()).toContain("ADEME");
    expect(text()).not.toContain("Aides");
    cleanup();
    vi.mocked(energyLabels).mockResolvedValue(null);
    expect((await show(720_000, 58))()).toBe("");
  });
});

describe("PurchaseCheck, a new flat", () => {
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

describe("PurchaseCheck, the aids", () => {
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const pick = (question: RegExp, name: string) =>
    fireEvent.click(within(screen.getByRole("group", { name: question })).getByRole("radio", { name }));

  it("asks a few questions, then saves the answers", async () => {
    const text = await show(420_000, 58, { isNew: true });
    click("Trouver nos aides");
    expect(document.activeElement?.textContent).toBe("Nos aides à l'achat");
    click("Voir nos aides");
    expect(screen.getByRole("alert").textContent).toBe("Répondez à toutes les questions.");
    pick(/Combien serez-vous/, "2");
    pick(/propriétaires/, "Depuis plus de 10 ans, ou jamais propriétaires");
    fireEvent.change(screen.getByLabelText(/revenus fiscaux/), { target: { value: "55 000" } });
    pick(/entreprise privée/, "Oui");
    pick(/logement social/, "Non");
    expect(text()).toContain("dans votre compte");
    click("Voir nos aides");
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(COUPLE));
    await waitFor(() => expect(screen.queryByLabelText(/revenus fiscaux/)).toBeNull());
  });

  it("asks recent owners about the exceptions only", async () => {
    await show(420_000, 58);
    click("Trouver nos aides");
    const exceptions = () => screen.queryByRole("group", { name: /l'un de ces cas/ });
    pick(/propriétaires/, "Depuis 2 à 10 ans");
    expect(exceptions()).toBeNull();
    for (const answer of ["Nous le sommes encore", "Depuis moins de 2 ans"]) {
      pick(/propriétaires/, answer);
      expect(exceptions()).toBeTruthy();
    }
  });

  it("explains that the year of the purchase does not matter", async () => {
    await show(420_000, 58);
    click("Trouver nos aides");
    const question = screen.getByRole("group", { name: /propriétaires/ });
    const help = document.getElementById(question.getAttribute("aria-describedby")!)!;
    expect(help.textContent).toContain("pas l'année de l'achat");
    expect(help.textContent).toContain("Un logement que vous louez à d'autres ne compte pas.");
    expect(help.textContent).toContain("Répondez pour ceux qui emprunteront");
  });

  it("gives the amounts, then each aid", async () => {
    const text = await show(420_000, 58, { isNew: true, answers: COUPLE });
    expect(text()).toContain("Prêt à taux zéro (PTZ) : 90 000 €");
    expect(text()).toContain("Prêt Action Logement : jusqu'à 30 000 €");
    expect(text()).not.toContain("Pour ce logement");
    click("Voir le détail de nos aides");
    expect(text()).toContain("Appartement neuf à 420 000 €, 2 personnes");
    for (const title of ["Pour ce logement", "Pas accessible", "À chercher ailleurs"]) {
      expect(screen.getByRole("heading", { name: title })).toBeTruthy();
    }
    expect(text()).toContain("Le plus proche est à 1,7 km.");
    expect(screen.getByRole("link", { name: "conseiller ADIL" })).toBeTruthy();
    click("Fermer");
    expect(text()).not.toContain("Pour ce logement");
  });

  it("lets them change or erase the answers", async () => {
    const text = await show(420_000, 58, { answers: COUPLE });
    click("Voir le détail de nos aides");
    click("Modifier nos réponses");
    expect(screen.getByLabelText<HTMLInputElement>(/revenus fiscaux/).value).toBe("55000");
    click("Annuler");
    expect(text()).toContain("Pour ce logement");
    click("Modifier nos réponses");
    click("Effacer nos réponses");
    expect(onSave).toHaveBeenCalledWith(null);
    await waitFor(() => expect(text()).not.toContain("Nos aides à l'achat"));
  });

  it("keeps what was typed when it could not be saved", async () => {
    await show(420_000, 58, { answers: COUPLE, isSaved: false });
    click("Voir le détail de nos aides");
    click("Modifier nos réponses");
    fireEvent.change(screen.getByLabelText(/revenus fiscaux/), { target: { value: "60000" } });
    click("Voir nos aides");
    expect((await screen.findByRole("alert")).textContent).toContain("n'ont pas pu être enregistrées");
    expect(screen.getByLabelText<HTMLInputElement>(/revenus fiscaux/).value).toBe("60000");
  });

  it("says when the answers or the rules could not be loaded", async () => {
    await show(420_000, 58, { answers: "error" });
    expect(screen.getByRole("alert").textContent).toContain("Vos réponses n'ont pas pu être chargées");
    cleanup();
    vi.mocked(aidPlace).mockRejectedValue(new Error("HTTP 503"));
    await show(420_000, 58, { answers: COUPLE });
    expect(screen.getByRole("alert").textContent).toBe("Les aides n'ont pas pu être chargées.");
  });

  it("is not for a rent", async () => {
    expect((await show(1250, 58, { answers: COUPLE }))()).not.toContain("Aides");
  });
});
