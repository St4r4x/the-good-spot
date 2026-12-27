// @vitest-environment jsdom
import type { HousingMarker } from "@/lib/housing";
import type { Itinerary } from "@/lib/itinerary";
import type { MyPlace } from "@/lib/my-places";
import { peopleOf } from "@/lib/people";
import type { Topic } from "@/lib/view";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Draft } from "./housing-fields";
import { housing, WALK } from "./housing-fixtures";
import type { HousingSheetProps } from "./housing-sheet";
import { HousingTopic } from "./housing-topic";

vi.mock("@/lib/places", () => ({ placesDate: async () => null }));

afterEach(cleanup);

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

type Options = Partial<HousingSheetProps> & {
  places?: MyPlace[];
};

function Topical({
  topic,
  housing: home,
  places = [],
  onShowPlace,
  ...over
}: Options & { topic: Topic; housing: HousingMarker; onShowPlace: () => void }) {
  const [draft, setDraft] = useState<Draft>({});
  return (
    <HousingTopic
      topic={topic}
      sheet={{
        housing: home,
        draft,
        onDraft: setDraft,
        onSaveDetails: async () => true,
        onSaveIsNew: async () => true,
        people: peopleOf({ name1: "Léa" }),
        limits: [30, 30],
        hasZone: true,
        goal: null,
        nearest: [],
        poiGroups: [],
        myPlaces: places,
        answers: "none",
        onRecompute: async () => null,
        isToCheck: false,
        onChecked: () => {},
        ...over,
      }}
      buyer={{ userId: "u1", answers: "none", onSave: async () => true }}
      myPlaces={{
        places,
        error: null,
        near: null,
        editing: null,
        onEditingChange: () => {},
        onSave: async () => null,
        onRemove: () => {},
      }}
      onTypesChange={() => {}}
      onShowPlace={onShowPlace}
    />
  );
}

function open(topic: Topic, home: HousingMarker, options: Options = {}) {
  const onShowPlace = vi.fn();
  render(<Topical topic={topic} housing={home} onShowPlace={onShowPlace} {...options} />);
  return onShowPlace;
}

describe("the trips of a housing", () => {
  it("shows each step", () => {
    open("trajets", housing("a", {}, { itineraries: [METRO, WALK] }));
    expect(screen.getByText("Total : 30 min · Écart : 10 min")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Léa.*Départ 8 h 31, arrivée 9 h/ })).toBeTruthy();
    const steps = screen.getByRole("list", { name: "Trajet de Léa" });
    expect([...steps.children].map((step) => step.textContent)).toEqual([
      "Marche jusqu'à Liège2 min",
      "Métro 13 direction Châtillon - Montrougede Liège à Saint-Lazare5 min",
      "Changement à pied3 min",
      "RER Ede Haussmann à Magenta, après 4 min d'attente6 min",
    ]);
    expect(screen.getByRole("heading", { name: /À pied, 20 min/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Voir sur la carte" }).getAttribute("href")).toBe("#carte/a");
  });

  it("asks again for what is missing", () => {
    const onRecompute = vi.fn(async () => null);
    const undrawn = housing("a", {}, { itineraries: [WALK, { mode: "walk", legs: [] }] });
    open("trajets", undrawn, { onRecompute });
    fireEvent.click(screen.getByRole("button", { name: /^Dessiner les trajets/ }));
    expect(onRecompute).toHaveBeenLastCalledWith(undrawn);
    cleanup();
    open("trajets", housing("a", {}, { itineraries: [WALK, null] }), { onRecompute });
    expect(screen.getByRole("button", { name: /^Chercher l'itinéraire/ })).toBeTruthy();
    cleanup();
    open("trajets", housing("a"));
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("what is around a housing", () => {
  it("shows the nearest place of a type on the map", () => {
    const shop = { lat: 1, lon: 2.001, name: "Primeur", group: "grocery" as const };
    const home = housing("a");
    const onShowPlace = open("autour", home, {
      nearest: [
        { group: "grocery", poi: shop, meters: 110 },
        { group: "padel", poi: null, meters: 5000 },
      ],
      poiGroups: ["grocery", "padel"],
    });
    fireEvent.click(screen.getByRole("button", { name: "Épicerie à 110 m : Primeur" }));
    expect(onShowPlace).toHaveBeenCalledWith({ poi: shop, housing: home });
    // There is none to show.
    expect(screen.getByText("Padel à plus de 5 km").closest("button")).toBeNull();
    expect(screen.getByRole("button", { name: "Padel", pressed: true })).toBeTruthy();
  });

  it("gives the time to each place of theirs, or the distance", () => {
    const place = (id: string, name: string, lat: number) => ({ id, name, address: "Rue X", lat, lon: 2.25 });
    const home = housing("a", {}, { placeTrips: { "48.81,2.25": { minutes: 14, mode: "walk" } } });
    open("lieux", home, { places: [place("p", "Piscine", 48.81), place("q", "Club", 48.82)] });
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Piscine14 min à pied (1,1 km à vol d'oiseau)Rue X",
      "Club2,2 km à vol d'oiseauRue X",
    ]);
  });
});

describe("a housing whose town is all there is", () => {
  const rough = housing("a", {}, { locationMeters: 1000 });

  it.each(["ecoles", "autour"] as const)("does not give what is around the centre: %s", (topic) => {
    open(topic, rough);
    expect(screen.getByText("Seule la ville est connue.")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Préciser le lieu" });
    expect(link.getAttribute("href")).toBe("#logements/a/adresse");
  });

  it("says where its trips start from", () => {
    open("trajets", rough);
    expect(screen.getByText("Temps calculés depuis le centre de la ville.")).toBeTruthy();
  });
});

describe("the listing and the notes", () => {
  const notes = () => screen.getByLabelText("Notes") as HTMLTextAreaElement;
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

  it("explains an invalid field without saving", () => {
    const onSaveDetails = vi.fn(async () => true);
    open("annonce", housing("a"), { onSaveDetails });
    fireEvent.change(screen.getByLabelText("Lien de l'annonce"), {
      target: { value: "javascript:alert(1)" },
    });
    save();
    expect(screen.getByRole("alert").textContent).toMatch(/lien/i);
    expect(onSaveDetails).not.toHaveBeenCalled();
  });

  it("saves these fields only, and says so", async () => {
    const onSaveDetails = vi.fn(async () => true);
    open("annonce", housing("a", { price: 1000 }), { onSaveDetails });
    fireEvent.change(notes(), { target: { value: "Lumineux" } });
    save();
    expect((await screen.findByRole("status")).textContent).toBe("C'est enregistré.");
    expect(onSaveDetails).toHaveBeenCalledWith({ listingUrl: null, notes: "Lumineux" });
  });

  it("keeps what was typed while a save was in progress, or when it failed", async () => {
    let finish: (saved: boolean) => void = () => {};
    const onSaveDetails = () => new Promise<boolean>((resolve) => (finish = resolve));
    open("annonce", housing("a"), { onSaveDetails });
    fireEvent.change(notes(), { target: { value: "Lumi" } });
    save();
    fireEvent.change(notes(), { target: { value: "Lumineux" } });
    finish(true);
    await screen.findByRole("button", { name: "Enregistrer" });
    expect(notes().value).toBe("Lumineux");
    save();
    finish(false);
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas enregistré/);
    expect(notes().value).toBe("Lumineux");
  });
});
