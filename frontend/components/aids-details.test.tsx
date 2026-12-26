// @vitest-environment jsdom
import { aidPlace } from "@/lib/aids";
import type { SavedAnswers } from "@/lib/buyer";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AidsDetails } from "./aids-details";
import { COUPLE, housing, textOf } from "./housing-fixtures";

vi.mock("@/lib/aids", async (original) => ({
  ...(await original<typeof import("@/lib/aids")>()),
  aidPlace: vi.fn(),
}));

beforeEach(() => {
  window.location.hash = "#logements/a/aides";
  vi.mocked(aidPlace).mockResolvedValue({ zone: "Abis", districtMeters: 1676 });
});
afterEach(cleanup);

type Options = { isNew?: boolean; answers?: SavedAnswers; isSaved?: boolean };

const onSave = vi.fn();

async function show(
  price: number,
  surface: number,
  { isNew = false, answers = "none", isSaved = true }: Options = {}
) {
  onSave.mockReset().mockResolvedValue(isSaved);
  const { container } = render(
    <AidsDetails housing={housing("a", { price, surface }, { isNew })} buyer={{ answers, onSave }} />
  );
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  return () => textOf(container);
}

describe("AidsDetails", () => {
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const pick = (question: RegExp, name: string) =>
    fireEvent.click(within(screen.getByRole("group", { name: question })).getByRole("radio", { name }));

  it("asks a few questions, then saves the answers", async () => {
    const text = await show(420_000, 58, { isNew: true });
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
  });

  it("asks recent owners about the exceptions only", async () => {
    await show(420_000, 58);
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
    const question = screen.getByRole("group", { name: /propriétaires/ });
    const help = document.getElementById(question.getAttribute("aria-describedby")!)!;
    expect(help.textContent).toContain("pas l'année de l'achat");
    expect(help.textContent).toContain("Un logement que vous louez à d'autres ne compte pas.");
    expect(help.textContent).toContain("Répondez pour ceux qui emprunteront");
  });

  it("gives the amounts, then each aid", async () => {
    const text = await show(420_000, 58, { isNew: true, answers: COUPLE });
    expect(text()).toContain("Prêt à taux zéro (PTZ)90 000 €");
    expect(text()).toContain("Prêt Action Logementjusqu'à 30 000 €");
    expect(text()).toContain("Appartement neuf à 420 000 €, 2 personnes");
    for (const title of ["Pour ce logement", "Pas accessible", "À chercher ailleurs"]) {
      expect(screen.getByRole("heading", { name: title })).toBeTruthy();
    }
    expect(text()).toContain("Le plus proche est à 1,7 km.");
    expect(screen.getByRole("link", { name: "conseiller ADIL" })).toBeTruthy();
  });

  it("lets them change or erase the answers", async () => {
    const text = await show(420_000, 58, { answers: COUPLE });
    click("Modifier nos réponses");
    expect(screen.getByLabelText<HTMLInputElement>(/revenus fiscaux/).value).toBe("55000");
    click("Annuler");
    expect(text()).toContain("Pour ce logement");
    click("Modifier nos réponses");
    click("Effacer nos réponses");
    expect(onSave).toHaveBeenCalledWith(null);
    // Back to the sheet: there is nothing left to show here.
    await waitFor(() => expect(window.location.hash).toBe("#logements/a"));
  });

  it("keeps what was typed when it could not be saved", async () => {
    await show(420_000, 58, { answers: COUPLE, isSaved: false });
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
    expect((await show(1250, 58, { answers: COUPLE }))()).toContain("pour l'achat d'un logement");
  });
});
