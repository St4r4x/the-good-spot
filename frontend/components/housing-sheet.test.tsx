// @vitest-environment jsdom
import { aidPlace } from "@/lib/aids";
import { energyLabels } from "@/lib/energy";
import type { HousingMarker } from "@/lib/housing";
import { peopleOf } from "@/lib/people";
import { pricesAround, type AreaPrices } from "@/lib/prices";
import { schoolsOf } from "@/lib/schools";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Draft } from "./housing-fields";
import { COUPLE, housing, textOf } from "./housing-fixtures";
import { HousingSheet } from "./housing-sheet";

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
vi.mock("@/lib/schools", async (original) => ({
  ...(await original<typeof import("@/lib/schools")>()),
  schoolsOf: vi.fn(),
}));

const AREA: AreaPrices = {
  from: "2024-07",
  until: "2026-06",
  trend: null,
  sizes: [0, 0, [1061, 1117, 1205, 12], 0, 0],
  offset: 20,
};

beforeEach(() => {
  localStorage.clear();
  vi.mocked(pricesAround).mockResolvedValue(AREA);
  vi.mocked(aidPlace).mockResolvedValue({ zone: "Abis", districtMeters: 1676 });
  vi.mocked(schoolsOf).mockResolvedValue(null);
  vi.mocked(energyLabels).mockReset().mockResolvedValue(null);
});
afterEach(cleanup);

type Props = Partial<Parameters<typeof HousingSheet>[0]> & { startWith?: Draft };

function Sheet({ housing: home, startWith = {}, ...over }: Props & { housing: HousingMarker }) {
  const [draft, setDraft] = useState(startWith);
  return (
    <HousingSheet
      housing={home}
      draft={draft}
      onDraft={setDraft}
      onSaveDetails={async () => true}
      onSaveIsNew={async () => true}
      people={peopleOf({ name1: "Léa" })}
      limits={[30, 30]}
      hasZone
      nearest={[]}
      poiGroups={[]}
      myPlaces={[]}
      goal={null}
      answers={COUPLE}
      onRecompute={async () => null}
      isToCheck={false}
      onChecked={() => {}}
      onShare={() => {}}
      onRemove={async () => true}
      {...over}
    />
  );
}

const show = (home: HousingMarker, props: Props = {}) => render(<Sheet housing={home} {...props} />);
const lines = () => screen.getAllByRole("listitem").map(textOf);
const loaded = () => waitFor(() => expect(screen.queryByText("Recherche…")).toBeNull());

describe("the sheet of a listing that was just read", () => {
  const read = housing("a", { price: 420_000, surface: 58 }, { locationMeters: 50 });
  const toCheck = { isToCheck: true, answers: "none" } as const;

  it("has what it says checked before anything about the price", async () => {
    const onChecked = vi.fn();
    const onSaveDetails = vi.fn(async () => true);
    const { rerender } = show(read, { ...toCheck, onChecked, onSaveDetails });
    await loaded();
    expect(screen.getByRole("heading", { name: "D'après l'annonce" })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Surface (m²)").value).toBe("58");
    expect(screen.queryByRole("link", { name: /^Prix/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /questions$/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("Prix ou loyer (€)"), { target: { value: "410 000" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onChecked).toHaveBeenCalled());
    expect(onSaveDetails).toHaveBeenCalledWith({ price: 410_000, surface: 58 });
    rerender(<Sheet housing={read} {...toCheck} isToCheck={false} />);
    await loaded();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: /^Prix/ }));
    expect(screen.getByRole("link", { name: /questions$/ })).toBeTruthy();
  });

  it("says how far the place can be, until the address is given", async () => {
    show(read);
    await loaded();
    expect(screen.getByRole("heading", { name: "Près du 7 Rue du Lac a" })).toBeTruthy();
    expect(screen.getByText("Lieu à 50 m près")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Préciser" }).getAttribute("href")).toBe("#logements/a/adresse");
  });

  it("goes on from where it was left to say more", async () => {
    const { unmount } = show(read, { wasPlacing: true });
    await loaded();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Préciser" }));
    unmount();
    // Nothing more to say.
    show(housing("a"), { wasPlacing: true });
    await loaded();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "7 Rue du Lac a" }));
  });

  it("does not take the centre of a town for the housing", async () => {
    show({ ...read, locationMeters: 1000 }, { isToCheck: false });
    await loaded();
    expect(screen.getByRole("heading", { name: "Centre de Ville-sur-Lac" })).toBeTruthy();
    expect(screen.getByText("Seule la ville est connue")).toBeTruthy();
    expect(screen.getByText("environ 10 min")).toBeTruthy();
    expect(lines().filter((line) => line.includes("Une fois le lieu plus précis"))).toHaveLength(2);
    for (const name of [/^Écoles/, /^Autour/]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("#logements/a/adresse");
    }
    // The price of the listing is still worth knowing.
    expect(screen.getByRole("link", { name: /^Prix/ }).getAttribute("href")).toBe("#logements/a/prix");
  });

  it("does not ask for more once the address is known, or before there is a zone", async () => {
    const { unmount } = show(housing("a"));
    expect(screen.queryByText(/^Lieu à/)).toBeNull();
    unmount();
    show(read, { hasZone: false });
    expect(screen.getByText(/^Lieu à/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Préciser" })).toBeNull();
  });
});

describe("the sheet of a housing", () => {
  it("tells the main fact on each subject, one tap from the rest", async () => {
    show(housing("a", { price: 720_000, surface: 58, notes: "Lumineux" }));
    await loaded();
    expect(screen.getByRole("heading", { name: "7 Rue du Lac a" })).toBe(
      document.activeElement
    );
    expect(lines()).toEqual([
      "TrajetsÀ pied pour vous deux",
      "Prix11 % au-dessus des ventes voisines12 410 €/m²",
      expect.stringMatching(/^AidesPas de prêt à taux zéro/),
      "AutourChoisir ce qui compte pour vous",
      "Nos lieuxAjouter un endroit où vous allez souvent",
      "Annonce et notesLumineux",
    ]);
    const targets = screen.getAllByRole("listitem").map((li) => li.querySelector("a")!.getAttribute("href"));
    expect(targets).toEqual(
      ["trajets", "prix", "aides", "autour", "lieux", "annonce"].map((topic) => `#logements/a/${topic}`)
    );
  });

  it("links to the listing in a new tab without giving it access to this page", () => {
    show(housing("a", { listingUrl: "https://a.example/42" }));
    const link = screen.getByRole("link", { name: "Annonce" });
    expect(link.getAttribute("href")).toBe("https://a.example/42");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("asks for the price until it is known, then goes on to what that tells", async () => {
    const onSaveDetails = vi.fn(async () => true);
    const { rerender } = show(housing("a"), { onSaveDetails });
    await loaded();
    expect(lines()[1]).toBe("ÉnergieLes étiquettes connues à cette adresse");
    fireEvent.change(screen.getByLabelText(/^Prix ou loyer/), { target: { value: "720 000" } });
    fireEvent.change(screen.getByLabelText(/^Surface/), { target: { value: "58" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onSaveDetails).toHaveBeenCalledWith({ price: 720_000, surface: 58 }));
    rerender(
      <Sheet housing={housing("a", { price: 720_000, surface: 58 })} onSaveDetails={onSaveDetails} />
    );
    expect(screen.queryByLabelText(/^Prix ou loyer/)).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(/^Prix/));
  });

  it("saves the status as soon as it is chosen, or says so", async () => {
    const onSaveDetails = vi.fn(async () => false);
    show(housing("a"), { onSaveDetails });
    const status = screen.getByLabelText("Statut") as HTMLSelectElement;
    fireEvent.change(status, { target: { value: "visit_planned" } });
    expect(status.value).toBe("visit_planned");
    expect(onSaveDetails).toHaveBeenCalledWith({ status: "visit_planned" });
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistré/);
    expect(status.value).toBe("");
  });

  const INVITE = "Quelles aides pour acheter ce logement ?";

  it("offers the questions about the aids once the price is known", async () => {
    show(housing("a", { price: 420_000 }), { answers: "none" });
    await loaded();
    expect(screen.getByRole("region", { name: INVITE })).toBeTruthy();
    expect(screen.queryByText("Trouver nos aides")).toBeNull();
    expect(screen.getByRole("link", { name: "Répondre à 7 questions" }).getAttribute("href")).toBe(
      "#logements/a/aides"
    );
    cleanup();
    show(housing("a"), { answers: "none" });
    expect(await screen.findByText("Trouver nos aides")).toBeTruthy();
    expect(screen.queryByText(INVITE)).toBeNull();
  });

  it("does not offer them again once they are put off", async () => {
    show(housing("a", { price: 420_000 }), { answers: "none" });
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Plus tard" }));
    expect(document.activeElement?.textContent).toContain("Trouver nos aides");
    cleanup();
    show(housing("b", { price: 500_000 }), { answers: "none" });
    expect(await screen.findByText("Trouver nos aides")).toBeTruthy();
    expect(screen.queryByText(INVITE)).toBeNull();
  });

  it("goes on from the invitation when the questions were left", () => {
    show(housing("a", { price: 420_000 }), { answers: "none", closedTopic: "aides" });
    expect(document.activeElement?.textContent).toBe("Répondre à 7 questions");
  });

  it("does not speak of aids for a rent", async () => {
    show(housing("a", { price: 1250, surface: 58 }), { answers: "none" });
    await loaded();
    expect(screen.queryByText("Aides")).toBeNull();
    expect(screen.queryByText(INVITE)).toBeNull();
    cleanup();
    show(housing("a", { price: 420_000, surface: 58 }), { answers: "error" });
    expect(screen.getByText("Vos réponses n'ont pas pu être chargées")).toBeTruthy();
  });

  it("is about the rent for those who rent", async () => {
    vi.mocked(energyLabels).mockResolvedValue([
      { letter: "D", surface: 40, floor: null, date: "2023-01", yearlyCost: null },
    ]);
    const { container } = show(housing("a", { price: 1450, surface: 38 }), { goal: "rent", answers: "none" });
    await loaded();
    expect(textOf(container)).toContain("1 450 € par mois · 38 m²");
    expect(lines()[1]).toBe("Loyer38,2 €/m² par moisSeule étiquette énergie connue ici : D");
    expect(screen.queryByText("Aides")).toBeNull();
    expect(screen.queryByText(INVITE)).toBeNull();
    cleanup();
    show(housing("a"), { goal: "rent" });
    expect(screen.getByLabelText("Loyer par mois (€)")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Neuf" })).toBeNull();
    cleanup();
    show(housing("a"), { goal: "buy" });
    expect(screen.getByLabelText("Prix (€)")).toBeTruthy();
    expect(energyLabels).toHaveBeenCalledTimes(2);
  });

  it("says what could not be loaded", async () => {
    vi.mocked(schoolsOf).mockRejectedValue(new Error("offline"));
    show(housing("a"));
    expect(await screen.findByText("Pas chargé : réessayez plus tard")).toBeTruthy();
  });

  it("does not show old times, and can compute them again", () => {
    const onRecompute = vi.fn(async () => null);
    const old = housing("a", {}, { timesOutdated: true });
    const { container } = show(old, { onRecompute });
    expect(container.textContent).not.toContain("10 min");
    fireEvent.click(screen.getByRole("button", { name: /^Recalculer/ }));
    expect(onRecompute).toHaveBeenCalledWith(old);
  });

  it("reminds of what was typed and not saved", async () => {
    show(housing("a", { price: 420_000 }), { startWith: { surface: "58" } });
    await loaded();
    expect(lines().filter((line) => line.includes("Saisie non enregistrée"))).toEqual([
      expect.stringMatching(/^Prix/),
    ]);
  });

  it("goes on from the subject that was just closed", () => {
    show(housing("a"), { closedTopic: "lieux" });
    expect(document.activeElement?.textContent).toMatch(/^Nos lieux/);
  });
});

describe("removing a housing", () => {
  const ask = () => fireEvent.click(screen.getByRole("button", { name: "Supprimer ce logement" }));
  const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));

  it("can be shared", () => {
    const onShare = vi.fn();
    show(housing("a"), { onShare });
    fireEvent.click(screen.getByRole("button", { name: "Partager" }));
    expect(onShare).toHaveBeenCalledOnce();
  });

  it("asks before, and can be given up", async () => {
    const onRemove = vi.fn(async () => true);
    show(housing("a"), { onRemove });
    await loaded();
    ask();
    const keep = screen.getByRole("button", { name: "Garder" });
    expect(document.activeElement).toBe(keep);
    fireEvent.click(keep);
    expect(onRemove).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Supprimer ce logement" }));
    ask();
    confirm();
    await waitFor(() => expect(onRemove).toHaveBeenCalledOnce());
  });

  it("says when it could not be done", async () => {
    show(housing("a"), { onRemove: async () => false });
    await loaded();
    ask();
    confirm();
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être supprimé/);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Supprimer" }).disabled).toBe(false);
  });
});
