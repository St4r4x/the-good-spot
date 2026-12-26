// @vitest-environment jsdom
import { aidPlace } from "@/lib/aids";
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
  vi.mocked(pricesAround).mockResolvedValue(AREA);
  vi.mocked(aidPlace).mockResolvedValue({ zone: "Abis", districtMeters: 1676 });
  vi.mocked(schoolsOf).mockResolvedValue(null);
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
      answers={COUPLE}
      onRecompute={async () => null}
      {...over}
    />
  );
}

const show = (home: HousingMarker, props: Props = {}) => render(<Sheet housing={home} {...props} />);
const lines = () => screen.getAllByRole("listitem").map(textOf);
const loaded = () => waitFor(() => expect(screen.queryByText("Recherche…")).toBeNull());

describe("the sheet of a housing", () => {
  it("tells the main fact on each subject, one tap from the rest", async () => {
    show(housing("a", { price: 720_000, surface: 58, notes: "Lumineux" }));
    await loaded();
    expect(screen.getByRole("heading", { name: "7 Rue du Lac a, Ville-sur-Lac" })).toBe(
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

  it("offers the questions about the aids, except for a rent", async () => {
    show(housing("a", { price: 420_000, surface: 58 }), { answers: "none" });
    expect(await screen.findByText("Trouver nos aides")).toBeTruthy();
    cleanup();
    show(housing("a", { price: 1250, surface: 58 }), { answers: "none" });
    await loaded();
    expect(screen.queryByText("Aides")).toBeNull();
    cleanup();
    show(housing("a", { price: 420_000, surface: 58 }), { answers: "error" });
    expect(screen.getByText("Vos réponses n'ont pas pu être chargées")).toBeTruthy();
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
