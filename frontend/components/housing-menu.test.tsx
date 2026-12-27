// @vitest-environment jsdom
import type { HousingMarker } from "@/lib/housing";
import type { Itinerary } from "@/lib/itinerary";
import { peopleOf } from "@/lib/people";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { housing, textOf, WALK } from "./housing-fixtures";
import { HousingMenu } from "./housing-menu";

afterEach(cleanup);

const METRO: Itinerary = {
  mode: "transit",
  legs: [
    { kind: "metro", line: "12", color: null, text_color: null, direction: null, from: "A", to: "B", minutes: 9, wait_minutes: 0 },
  ],
};

const actions = () => ({
  onStatus: vi.fn(async () => true),
  onShare: vi.fn(),
  onRemove: vi.fn(async () => true),
  onClose: vi.fn(),
});
const menuOf = (home: HousingMarker | undefined, over: Partial<ComponentProps<typeof HousingMenu>> = {}) => (
  <HousingMenu
    housing={home}
    people={peopleOf({ name1: "Léa", name2: "Karim" })}
    limits={[30, 30]}
    goal={null}
    to={{ space: "map", home: "a" }}
    {...actions()}
    {...over}
  />
);
const LINK = "https://annonces.example/42";
const HOME = housing(
  "a",
  { price: 610_000, surface: 62, status: "to_contact", listingUrl: LINK },
  { itineraries: [WALK, METRO] }
);
const panel = () => screen.getByRole("dialog", { name: "7 Rue du Lac a" });

it("says where it is and how each person goes to work", () => {
  render(menuOf(HOME));
  expect(textOf(panel())).toContain("Ville-sur-Lac · 62 m² · 610 000 €");
  expect(panel().textContent).toContain("Léa, à pied10 min");
  expect(panel().textContent).toContain("Karim, métro 1220 min");
  expect(panel().textContent).toContain("Dans la zone");
});

it("does not give old times as new ones", () => {
  render(menuOf(housing("a", {}, { timesOutdated: true, itineraries: [null, null] })));
  expect(panel().textContent).toContain("Trajets calculés avec vos anciens réglages.");
  expect(panel().textContent).not.toContain("10 min");
});

it("leads to the map and to the listing, when there is one", () => {
  const { rerender } = render(menuOf(HOME));
  expect(screen.getByRole("link", { name: "Voir sur la carte" }).getAttribute("href")).toBe("#carte/a");
  expect(screen.getByRole("link", { name: "Ouvrir l'annonce" }).getAttribute("href")).toBe(LINK);
  rerender(menuOf(housing("a")));
  expect(screen.queryByRole("link", { name: "Ouvrir l'annonce" })).toBeNull();
});

it("changes the status or takes it off, and says when it could not", async () => {
  const onStatus = vi.fn(async () => false);
  render(menuOf(HOME, { onStatus }));
  const status = within(screen.getByRole("group", { name: "Statut" }));
  expect(status.getByRole("button", { pressed: true }).textContent).toBe("À contacter");
  fireEvent.click(status.getByRole("button", { name: "Visité" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistré/);
  fireEvent.click(status.getByRole("button", { name: "À contacter" }));
  expect(onStatus.mock.calls).toEqual([["visited"], [null]]);
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
});

it("closes before sharing, and with Escape", () => {
  const over = actions();
  render(menuOf(HOME, over));
  fireEvent.click(screen.getByRole("button", { name: "Partager" }));
  expect(over.onClose).toHaveBeenCalledTimes(1);
  expect(over.onShare).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(panel(), { key: "Escape" });
  expect(over.onClose).toHaveBeenCalledTimes(2);
});

it("asks before removing it", async () => {
  const over = actions();
  const { rerender } = render(menuOf(HOME, over));
  fireEvent.click(screen.getByRole("button", { name: "Supprimer ce logement" }));
  expect(over.onRemove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
  await waitFor(() => expect(over.onRemove).toHaveBeenCalledTimes(1));
  // It is gone: the panel closes with what it said.
  rerender(menuOf(undefined, over));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
