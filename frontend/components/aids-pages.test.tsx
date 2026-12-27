// @vitest-environment jsdom
import type { AidsView } from "@/components/buyer-questions";
import type { BuyerAnswers, SavedAnswers } from "@/lib/buyer";
import { keepDraft } from "@/lib/buyer-memory";
import { go, useView } from "@/lib/view";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AidsPages } from "./aids-pages";
import { COUPLE, textOf } from "./housing-fixtures";

const HOME = { space: "homes", home: "a", topic: "aides" } as const;
const PROJECT = { space: "project", page: "aides" } as const;

const onSave = vi.fn<(answers: BuyerAnswers | null) => boolean>();

function Pages({ base, saved }: { base: AidsView; saved: SavedAnswers }) {
  const view = useView();
  const [answers, setAnswers] = useState(saved);
  return (
    <AidsPages
      base={base}
      step={"step" in view ? view.step : undefined}
      parentLabel="7 Rue du Lac"
      lastLabel="Voir nos aides"
      buyer={{
        userId: "u1",
        answers,
        onSave: async (values) => {
          const isSaved = onSave(values);
          if (isSaved) setAnswers(values ?? "none");
          return isSaved;
        },
      }}
    >
      {base.space === "homes" ? ({ income }) => <p>Aides pour {income}</p> : undefined}
    </AidsPages>
  );
}

function show(saved: SavedAnswers = "none", base: AidsView = HOME) {
  go(base.space === "homes" ? { space: "homes", home: "a" } : { space: "project" });
  go(base);
  return render(<Pages base={base} saved={saved} />);
}

const title = () => screen.getByRole("heading", { level: 2 }).textContent;
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
// Some of the spaces do not break.
const option = (name: string) =>
  screen.getByRole<HTMLInputElement>("radio", { name: (text) => text.replace(/\s/g, " ") === name });
const pick = (name: string) => fireEvent.click(option(name));
const income = () => screen.getByLabelText<HTMLInputElement>(/^Revenus de/);
const savings = () => screen.getByLabelText<HTMLInputElement>(/^Apport/);
const answer = (name: string) => {
  pick(name);
  click("Continuer");
};
const at = (hash: string) => waitFor(() => expect(window.location.hash).toBe(hash));

beforeEach(() => {
  // As in a browser, where it resolves once the page has moved.
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as never;
  sessionStorage.clear();
  window.history.replaceState(null, "", "/app/");
  onSave.mockReset().mockReturnValue(true);
});
afterEach(cleanup);

describe("the questions about the aids", () => {
  it("come one at a time, then give way to the aids", async () => {
    show();
    expect(title()).toBe("Combien serez-vous dans le logement ?");
    expect(screen.getByText("Question 1 sur 7")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retour" })).toBeNull();
    answer("2");
    expect(title()).toBe("Qui empruntera ?");
    answer("Nous, ensemble");
    expect(title()).toContain("propriétaires de votre résidence principale");
    expect(document.activeElement?.textContent).toBe(title());
    answer("Jamais, ou il y a plus de 10 ans");
    expect(window.location.hash).toBe("#logements/a/aides/revenus");
    expect(screen.getByText("Question 4 sur 7")).toBeTruthy();
    expect(screen.getByText(/Gardé dans votre compte/)).toBeTruthy();
    fireEvent.change(income(), { target: { value: "55 000" } });
    click("Continuer");
    expect(title()).toBe("Quel est votre apport ?");
    fireEvent.change(savings(), { target: { value: "40 000" } });
    click("Continuer");
    answer("Oui");
    pick("Non");
    const length = window.history.length;
    click("Voir nos aides");
    expect(await screen.findByText("Aides pour 55000")).toBeTruthy();
    expect(onSave.mock.calls).toEqual([[COUPLE]]);
    await at("#logements/a/aides");
    expect(window.history.length).toBe(length);
    expect(window.history.state.trail).toEqual(["#carte", "#logements/a"]);
    expect(sessionStorage.length).toBe(0);
  });

  it("do not go on without an answer", () => {
    show();
    click("Continuer");
    expect(screen.getByRole("alert").textContent).toBe("Choisissez une réponse.");
    pick("2");
    expect(screen.queryByRole("alert")).toBeNull();
    click("Continuer");
    answer("Nous, ensemble");
    answer("Jamais, ou il y a plus de 10 ans");
    fireEvent.change(income(), { target: { value: "beaucoup" } });
    click("Continuer");
    expect(screen.getByRole("alert").textContent).toMatch(/^Les revenus doivent être un nombre/);
    expect(title()).toBe("Quels sont vos revenus ?");
  });

  it("have one more for recent owners only", () => {
    show();
    answer("2");
    answer("Nous, ensemble");
    pick("Vendu ou quitté depuis 2 à 10 ans");
    expect(screen.getByText("Question 3 sur 7")).toBeTruthy();
    for (const name of ["Nous le sommes encore", "Vendu ou quitté depuis moins de 2 ans"]) {
      pick(name);
      expect(screen.getByText("Question 3 sur 8")).toBeTruthy();
    }
    click("Continuer");
    expect(title()).toBe("Êtes-vous dans l'un de ces cas ?");
    expect(screen.getByText(/l'usufruit/)).toBeTruthy();
  });

  it("are about the one who borrows when there is only one", () => {
    show();
    answer("2");
    answer("Une seule personne");
    expect(title()).toMatch(/^La personne qui emprunte a-t-elle été propriétaire/);
    answer("Elle l'est encore");
    expect(screen.getByText(/^La personne qui emprunte n'a que l'usufruit/)).toBeTruthy();
    answer("Non");
    expect(screen.getByText(/même celles qui n'empruntent pas/)).toBeTruthy();
    fireEvent.change(income(), { target: { value: "55 000" } });
    click("Continuer");
    expect(screen.getByText(/celui de la personne qui n'emprunte pas/)).toBeTruthy();
    fireEvent.change(savings(), { target: { value: "0" } });
    click("Continuer");
    expect(title()).toMatch(/^La personne qui emprunte est-elle salariée/);
  });

  it("do not ask who borrows to someone alone", () => {
    show();
    answer("1");
    expect(screen.getByText("Question 2 sur 6")).toBeTruthy();
    expect(title()).toContain("propriétaires");
  });

  it("go back one by one, with what was answered", async () => {
    show();
    answer("2");
    answer("Nous, ensemble");
    answer("Jamais, ou il y a plus de 10 ans");
    click("Retour");
    await waitFor(() => expect(title()).toContain("propriétaires"));
    expect(option("Jamais, ou il y a plus de 10 ans").checked).toBe(true);
    // As with the button of the phone.
    act(() => window.history.back());
    await waitFor(() => expect(title()).toBe("Qui empruntera ?"));
    expect(option("Nous, ensemble").checked).toBe(true);
  });

  it("can be left at once, and are still answered when they come back", async () => {
    show();
    answer("2");
    answer("Nous, ensemble");
    click(/^Fermer/);
    await at("#logements/a");
    cleanup();
    act(() => go(HOME));
    render(<Pages base={HOME} saved="none" />);
    expect(option("2").checked).toBe(true);
  });

  it("start again from the first one without the answers before", () => {
    window.history.replaceState(null, "", "#logements/a/aides/revenus");
    const { unmount } = render(<Pages base={HOME} saved="none" />);
    expect(title()).toContain("Combien");
    unmount();
    // Closed by the phone at that point: the answers are still there.
    keepDraft("u1", {
      people: "2",
      isSingleBorrower: "no",
      lastOwned: "over_10_years",
      isExempt: "",
      income: "",
      savings: "",
      isPrivateEmployee: "",
      isSocialTenant: "",
    });
    render(<Pages base={HOME} saved="none" />);
    expect(title()).toBe("Quels sont vos revenus ?");
  });

  it("stay there when the answers could not be saved", async () => {
    keepDraft("u1", {
      people: "2",
      isSingleBorrower: "no",
      lastOwned: "over_10_years",
      isExempt: "",
      income: "55000",
      savings: "0",
      isPrivateEmployee: "yes",
      isSocialTenant: "no",
    });
    onSave.mockReturnValue(false);
    show();
    act(() => go({ ...HOME, step: "logement-social" }));
    click("Voir nos aides");
    expect((await screen.findByRole("alert")).textContent).toContain("n'ont pas pu être enregistrées");
    expect(option("Non").checked).toBe(true);
    expect(sessionStorage.length).toBe(1);
  });
});

describe("the answers", () => {
  const lines = () => screen.getAllByRole("listitem").map(textOf);
  const open = (name: RegExp) => fireEvent.click(screen.getByRole("link", { name }));

  it("are listed, and change one at a time", async () => {
    show(COUPLE, PROJECT);
    expect(lines()).toEqual([
      "Dans le logement2 personnes",
      "Qui empruntera ?Nous, ensemble",
      "Propriétaires de votre résidence principaleJamais, ou il y a plus de 10 ans",
      "Revenus fiscaux de référence55 000 € par an",
      "Votre apport40 000 €",
      "Salarié d'une entreprise privée de 10 personnes ou plusOui",
      "Locataires d'un logement socialNon",
    ]);
    open(/^Revenus/);
    expect(screen.queryByText(/^Question/)).toBeNull();
    expect(income().value.replace(/\s/g, " ")).toBe("55 000");
    fireEvent.change(income(), { target: { value: "60 000" } });
    click("Enregistrer");
    await waitFor(() => expect(lines()[3]).toBe("Revenus fiscaux de référence60 000 € par an"));
    expect(onSave.mock.calls).toEqual([[{ ...COUPLE, income: 60_000 }]]);
    expect(window.location.hash).toBe("#projet/aides");
  });

  it("ask a recent owner about the exceptions before saving", async () => {
    show(COUPLE, PROJECT);
    open(/^Propriétaires/);
    pick("Nous le sommes encore");
    click("Continuer");
    click("Enregistrer");
    expect(screen.getByRole("alert").textContent).toBe("Choisissez une réponse.");
    pick("Oui");
    click("Enregistrer");
    await waitFor(() => expect(lines()[3]).toBe("Usufruit, invalidité ou catastropheOui"));
    expect(onSave.mock.calls).toEqual([[{ ...COUPLE, lastOwned: "still", isExempt: true }]]);
    expect(window.location.hash).toBe("#projet/aides");
  });

  it("are asked again about the one who borrows, when it changes", async () => {
    show(COUPLE, PROJECT);
    open(/^Qui empruntera/);
    click("Enregistrer");
    await at("#projet/aides");
    open(/^Qui empruntera/);
    pick("Une seule personne");
    click("Continuer");
    expect(title()).toMatch(/^La personne qui emprunte a-t-elle été propriétaire/);
    expect(option("Jamais, ou il y a plus de 10 ans").checked).toBe(false);
    answer("Jamais, ou il y a plus de 10 ans");
    expect(title()).toMatch(/^La personne qui emprunte est-elle salariée/);
    pick("Non");
    click("Enregistrer");
    await waitFor(() => expect(lines()[1]).toBe("Qui empruntera ?Une seule personne"));
    expect(lines()[2]).toBe("Propriétaire de sa résidence principaleJamais, ou il y a plus de 10 ans");
    expect(onSave).toHaveBeenLastCalledWith({
      ...COUPLE,
      isSingleBorrower: true,
      isPrivateEmployee: false,
    });
  });

  it("ask what was not asked before", async () => {
    show({ ...COUPLE, isSingleBorrower: null, savings: null }, PROJECT);
    expect(lines()[1]).toBe("Qui empruntera ?À indiquer");
    expect(lines()[4]).toBe("Votre apportÀ indiquer");
    open(/^Dans le logement/);
    pick("3");
    click("Continuer");
    answer("Nous, ensemble");
    fireEvent.change(savings(), { target: { value: "0" } });
    click("Enregistrer");
    await waitFor(() => expect(lines()[4]).toBe("Votre apport0 €"));
    expect(onSave.mock.calls).toEqual([[{ ...COUPLE, people: 3, savings: 0 }]]);
  });

  it("forget a change that was not saved", async () => {
    show(COUPLE, PROJECT);
    open(/^Revenus/);
    fireEvent.change(income(), { target: { value: "1" } });
    open(/^Nos aides/);
    await at("#projet/aides");
    open(/^Revenus/);
    expect(income().value).not.toBe("1");
    expect(sessionStorage.length).toBe(0);
  });

  it("are over the aids of a housing, and come back to them", async () => {
    show(COUPLE);
    expect(screen.getByText("Aides pour 55000")).toBeTruthy();
    act(() => go({ ...HOME, step: "reponses" }));
    expect(title()).toBe("Nos réponses");
    open(/^Dans le logement/);
    pick("3");
    click("Enregistrer");
    await waitFor(() => expect(lines()[0]).toBe("Dans le logement3 personnes"));
    open(/^Nos aides/);
    expect(await screen.findByText("Aides pour 55000")).toBeTruthy();
  });

  it("can be erased, unless the database refuses", async () => {
    onSave.mockReturnValue(false);
    show(COUPLE, PROJECT);
    click("Effacer nos réponses");
    expect((await screen.findByRole("alert")).textContent).toContain("n'ont pas pu être effacées");
    onSave.mockReturnValue(true);
    click("Effacer nos réponses");
    await at("#projet");
    expect(onSave).toHaveBeenLastCalledWith(null);
  });

  it("are not asked again when they could not be loaded", () => {
    show("error");
    expect(screen.getByRole("alert").textContent).toContain("n'ont pas pu être chargées");
    expect(screen.queryByRole("radio")).toBeNull();
  });
});
