// @vitest-environment jsdom
import type { HousingMarker } from "@/lib/housing";
import { NO_DETAILS, type HousingDetails } from "@/lib/housing-details";
import type { Itinerary } from "@/lib/itinerary";
import type { MyPlace } from "@/lib/my-places";
import { peopleOf } from "@/lib/people";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HousingList } from "./housing-list";

afterEach(cleanup);

const WALK: Itinerary = { mode: "walk", legs: [], path: null };
const METRO: Itinerary = {
  mode: "transit",
  departure: "08:31",
  arrival: "09:00",
  transfers: 1,
  legs: [
    { kind: "walk", minutes: 2, to: "Liège" },
    {
      kind: "metro",
      line: "13",
      color: "6ec4e8",
      text_color: "000000",
      direction: "Châtillon - Montrouge",
      from: "Liège",
      to: "Saint-Lazare",
      minutes: 5,
      wait_minutes: 0,
    },
    { kind: "walk", minutes: 3, to: "Saint-Lazare" },
    {
      kind: "rer",
      line: "E",
      color: null,
      text_color: null,
      direction: null,
      from: "Haussmann",
      to: "Magenta",
      minutes: 6,
      wait_minutes: 4,
    },
  ],
};

const housing = (id: string | undefined, details: Partial<HousingDetails> = {}): HousingMarker => ({
  id,
  lat: 1,
  lon: 2,
  inZone: true,
  resolvedAddress: `Logement ${id}`,
  timeToWork1Minutes: 10,
  timeToWork2Minutes: 20,
  itineraries: [WALK, WALK],
  details: { ...NO_DETAILS, ...details },
  isNew: false,
  placeTrips: {},
});

function renderList(
  items: HousingMarker[],
  onSaveDetails = vi.fn(async () => true),
  onRecompute: (index: number) => void = () => {},
  myPlaces: MyPlace[] = [],
  others: Partial<ComponentProps<typeof HousingList>> = {}
) {
  render(
    <HousingList
      items={items}
      people={peopleOf({ name1: "Léa" })}
      limits={[30, 30]}
      open
      onOpenChange={() => {}}
      nearest={items.map(() => [])}
      myPlaces={myPlaces}
      onRemove={() => {}}
      onFocus={() => {}}
      onShowPlace={() => {}}
      onRecompute={onRecompute}
      onSaveDetails={onSaveDetails}
      onSaveIsNew={async () => true}
      buyer={{ answers: "none", onSave: async () => true }}
      hasZone
      isLoading={false}
      {...others}
    />
  );
  return onSaveDetails;
}

const open = (id: string) =>
  fireEvent.click(screen.getByRole("button", { name: `Ouvrir la fiche de Logement ${id}` }));

describe("HousingList own places", () => {
  it("gives the time to each place, and the distance too in an open sheet", () => {
    const place = (id: string, name: string, lat: number) => ({ id, name, address: "x", lat, lon: 2 });
    const timed = { ...housing("a"), placeTrips: { "1.01,2": { minutes: 14, mode: "walk" as const } } };
    renderList([timed], undefined, undefined, [
      place("p", "Piscine", 1.01),
      place("q", "Club", 1.02),
    ]);
    const lines = () =>
      within(screen.getByRole("list", { name: "Mes lieux" }))
        .getAllByRole("listitem")
        .map((line) => line.textContent);
    expect(lines()).toEqual(["Piscine : 14 min à pied", "Club à 2,2 km"]);
    open("a");
    expect(lines()).toEqual([
      "Piscine : 14 min à pied (1,1 km à vol d'oiseau)",
      "Club à 2,2 km",
    ]);
  });
});

describe("HousingList nearest places", () => {
  it("shows one on the map from an open sheet", () => {
    const shop = { lat: 1, lon: 2.001, name: "Primeur", group: "grocery" as const };
    const onShowPlace = vi.fn();
    const near = [
      { group: "grocery" as const, poi: shop, meters: 110 },
      { group: "padel" as const, poi: null, meters: 5000 },
    ];
    const home = housing("a");
    renderList([home], undefined, undefined, [], { nearest: [near], onShowPlace });
    expect(screen.queryByRole("button", { name: /Épicerie/ })).toBeNull();
    open("a");
    fireEvent.click(screen.getByRole("button", { name: "Épicerie à 110 m : Primeur" }));
    expect(onShowPlace).toHaveBeenCalledWith({ poi: shop, housing: home });
    // There is none to show.
    expect(screen.queryByRole("button", { name: /Padel/ })).toBeNull();
    expect(screen.getByText("Padel à plus de 5 km")).toBeTruthy();
  });
});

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
  it("names each person and says who is over their limit", () => {
    renderList([{ ...housing("a"), inZone: false, timeToWork1Minutes: 34 }]);
    const text = screen.getByRole("listitem").textContent;
    expect(text).toContain("Léa : 34 min");
    expect(text).toContain("Lieu 2 : 20 min");
    expect(text).toContain("4 min de trop pour Léa");
  });
});

describe("HousingList itineraries", () => {
  it("shows which lines to take, or the travel mode", () => {
    renderList([{ ...housing("a"), itineraries: [METRO, { mode: "bicycle", legs: [] }] }]);
    const text = screen.getByRole("listitem").textContent;
    expect(text).toMatch(/Métro 13.*RER E.*1 correspondance/);
    expect(text).toContain("À vélo");
    expect(text).not.toContain("direction");
  });

  it("shows each step in the open sheet", () => {
    renderList([{ ...housing("a"), itineraries: [METRO, WALK] }]);
    open("a");
    expect(screen.getByRole("heading", { name: /Léa.*Départ 8 h 31, arrivée 9 h/ })).toBeTruthy();
    const steps = screen.getByRole("list", { name: "Trajet de Léa" });
    expect([...steps.children].map((step) => step.textContent)).toEqual([
      "Marche jusqu'à Liège2 min",
      "Métro 13 direction Châtillon - Montrougede Liège à Saint-Lazare5 min",
      "Changement à pied3 min",
      "RER Ede Haussmann à Magenta, après 4 min d'attente6 min",
    ]);
    expect(screen.getByRole("heading", { name: /À pied, 20 min/ })).toBeTruthy();
  });

  it("offers to draw the trips of a housing tested before they could be", () => {
    const onRecompute = vi.fn();
    const old: Itinerary = { mode: "walk", legs: [] };
    renderList([housing("a"), { ...housing("b"), itineraries: [WALK, old] }], undefined, onRecompute);
    fireEvent.click(screen.getByRole("button", { name: /^Dessiner les trajets/ }));
    expect(onRecompute).toHaveBeenCalledWith(1);
  });

  it("offers to look for an itinerary that is not known", () => {
    const onRecompute = vi.fn();
    renderList(
      [housing("a"), { ...housing("b"), itineraries: [METRO, null] }],
      undefined,
      onRecompute
    );
    fireEvent.click(screen.getByRole("button", { name: "Chercher l'itinéraire de Logement b" }));
    expect(onRecompute).toHaveBeenCalledWith(1);
  });
});

describe("HousingList sorting", () => {
  const timed = (id: string, times: [number, number], details: Partial<HousingDetails> = {}) => ({
    ...housing(id, details),
    timeToWork1Minutes: times[0],
    timeToWork2Minutes: times[1],
  });
  const addresses = () =>
    screen.getAllByRole("button", { name: /^Logement/ }).map((b) => b.textContent);
  const sortBy = (label: string) => {
    const select = screen.getByLabelText("Trier par") as HTMLSelectElement;
    const option = [...select.options].find((o) => o.textContent === label)!;
    fireEvent.change(select, { target: { value: option.value } });
  };

  it("shows each housing's total and gap, except when its times are outdated", () => {
    renderList([timed("a", [12, 18]), { ...timed("b", [12, 18]), timesOutdated: true }]);
    expect(screen.getAllByText("Total : 30 min · Écart : 6 min")).toHaveLength(1);
  });

  it("offers no sorting for a single housing", () => {
    renderList([housing("a")]);
    expect(screen.getByRole("heading", { name: /1 logement/ })).toBeTruthy();
    expect(screen.queryByLabelText("Trier par")).toBeNull();
  });

  it("sorts the list and still acts on the right housing", () => {
    const onRemove = vi.fn();
    const onFocus = vi.fn();
    const items = [timed("a", [30, 30]), timed("b", [5, 25]), timed("c", [20, 21])];
    render(
      <HousingList
        items={items}
        people={peopleOf({})}
        limits={[30, 30]}
        open
        onOpenChange={() => {}}
        nearest={[[], [], []]}
        myPlaces={[]}
        onRemove={onRemove}
        onFocus={onFocus}
        onShowPlace={() => {}}
        onRecompute={() => {}}
        onSaveDetails={async () => true}
        onSaveIsNew={async () => true}
        buyer={{ answers: "none", onSave: async () => true }}
        hasZone
        isLoading={false}
      />
    );
    // The fairest trips come first until another order is picked.
    expect(addresses()).toEqual(["Logement a", "Logement c", "Logement b"]);
    sortBy("Ordre d'ajout");
    expect(addresses()).toEqual(["Logement a", "Logement b", "Logement c"]);
    sortBy("Trajet total");
    expect(addresses()).toEqual(["Logement b", "Logement c", "Logement a"]);
    open("b");
    fireEvent.click(screen.getByRole("button", { name: "Supprimer Logement b" }));
    expect(onRemove).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "Logement a" }));
    expect(onFocus).toHaveBeenCalledWith(0);
  });

  it("follows a housing that saving its sheet has moved", async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.querySelector("button")!.textContent!);
    };
    renderList([housing("a", { price: 900 }), housing("b", { price: 1000 })]);
    sortBy("Prix");
    open("a");
    expect(scrolled).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(scrolled).toEqual(["Logement a"]));
  });
});
