// @vitest-environment jsdom
import type { HousingMarker } from "@/lib/housing";
import { NO_DETAILS, type HousingDetails } from "@/lib/housing-details";
import { peopleOf } from "@/lib/people";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HousingList } from "./housing-list";

afterEach(cleanup);

const housing = (id: string | undefined, details: Partial<HousingDetails> = {}): HousingMarker => ({
  id,
  lat: 1,
  lon: 2,
  inZone: true,
  resolvedAddress: `Logement ${id}`,
  timeToWork1Minutes: 10,
  timeToWork2Minutes: 20,
  details: { ...NO_DETAILS, ...details },
});

function renderList(items: HousingMarker[], onSaveDetails = vi.fn(async () => true)) {
  render(
    <HousingList
      items={items}
      people={peopleOf({ name1: "Léa" })}
      limits={[30, 30]}
      open
      onOpenChange={() => {}}
      nearestSchools={items.map(() => null)}
      onRemove={() => {}}
      onFocus={() => {}}
      onRecompute={() => {}}
      onSaveDetails={onSaveDetails}
      hasZone
      isLoading={false}
    />
  );
  return onSaveDetails;
}

const open = (id: string) =>
  fireEvent.click(screen.getByRole("button", { name: `Ouvrir la fiche de Logement ${id}` }));

describe("HousingList details", () => {
  it("opens one sheet at a time and keeps what was typed in a closed one", () => {
    renderList([housing("a"), housing("b")]);
    expect(screen.queryByLabelText("Notes")).toBeNull();
    open("a");
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Lumineux" } });
    open("b");
    expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe("");
    expect(screen.getByText("Saisie non enregistrée")).toBeTruthy();
    open("a");
    expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe("Lumineux");
  });

  it("links to the listing in a new tab without giving it access to this page", () => {
    renderList([housing("a", { listingUrl: "https://a.example/42" }), housing("b")]);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("https://a.example/42");
    expect(links[0].getAttribute("target")).toBe("_blank");
    expect(links[0].getAttribute("rel")).toContain("noopener");
  });

  it("explains an invalid field without saving", () => {
    const onSaveDetails = renderList([housing("a")]);
    open("a");
    fireEvent.change(screen.getByLabelText("Lien de l'annonce"), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(screen.getByRole("alert").textContent).toMatch(/lien/i);
    expect(onSaveDetails).not.toHaveBeenCalled();
  });

  it("keeps what was typed while a save was in progress", async () => {
    let finish: (saved: boolean) => void = () => {};
    renderList([housing("a")], vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve))));
    open("a");
    const notes = () => screen.getByLabelText("Notes") as HTMLTextAreaElement;
    fireEvent.change(notes(), { target: { value: "Lumi" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    fireEvent.change(notes(), { target: { value: "Lumineux" } });
    finish(true);
    await screen.findByRole("button", { name: "Enregistrer" });
    expect(notes().value).toBe("Lumineux");
  });

  it("offers no sheet for a housing that is not in the database", () => {
    renderList([housing(undefined)]);
    expect(screen.queryByRole("button", { name: /fiche/ })).toBeNull();
  });
});

describe("HousingList trips", () => {
  const addresses = () =>
    screen.getAllByRole("listitem").map((li) => /Logement \w/.exec(li.textContent!)![0]);

  it("lists balanced trips first, or the last tested ones", () => {
    renderList([
      { ...housing("a"), timeToWork2Minutes: 29 },
      { ...housing("b"), timeToWork2Minutes: 11 },
      { ...housing("c"), timeToWork2Minutes: 20 },
    ]);
    expect(addresses()).toEqual(["Logement b", "Logement c", "Logement a"]);
    fireEvent.change(screen.getByLabelText("Trier les logements"), { target: { value: "newest" } });
    expect(addresses()).toEqual(["Logement c", "Logement b", "Logement a"]);
  });

  it("names each person and says who is over their limit", () => {
    renderList([{ ...housing("a"), inZone: false, timeToWork1Minutes: 34 }]);
    const text = screen.getByRole("listitem").textContent;
    expect(text).toContain("Léa : 34 min");
    expect(text).toContain("Lieu 2 : 20 min");
    expect(text).toContain("4 min de trop pour Léa");
  });
});
