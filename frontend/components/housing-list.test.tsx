// @vitest-environment jsdom
import { aidPlace } from "@/lib/aids";
import type { HousingMarker, HousingSort } from "@/lib/housing";
import type { HousingDetails } from "@/lib/housing-details";
import { peopleOf } from "@/lib/people";
import { pricesAround, type AreaPrices } from "@/lib/prices";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COUPLE, housing, textOf } from "./housing-fixtures";
import { HousingList } from "./housing-list";
import { drag, lift, move, press } from "./touch-fixtures";

vi.mock("@/lib/prices", async (original) => ({
  ...(await original<typeof import("@/lib/prices")>()),
  pricesAround: vi.fn(),
}));
vi.mock("@/lib/aids", async (original) => ({
  ...(await original<typeof import("@/lib/aids")>()),
  aidPlace: vi.fn(),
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
});
afterEach(cleanup);

type ListProps = ComponentProps<typeof HousingList>;

function SortedList(props: Omit<ListProps, "sort" | "onSortChange">) {
  const [sort, setSort] = useState<HousingSort>("gap");
  return <HousingList {...props} sort={sort} onSortChange={setSort} />;
}

const listOf = (housings: HousingMarker[], over: Partial<ListProps> = {}) => (
  <SortedList
    housings={housings}
    error={null}
    people={peopleOf({ name1: "Léa" })}
    limits={[30, 30]}
    hasZone
    goal={null}
    answers="none"
    onStatus={() => {}}
    onMenu={() => {}}
    isShown
    takesFocus={false}
    onRecompute={async () => null}
    isBesideMap={false}
    {...over}
  >
    <p>The form</p>
  </SortedList>
);
const rows = () => screen.getAllByRole("listitem");
const streets = () => rows().map((row) => within(row).getByRole("link").textContent);

describe("a housing in the list", () => {
  it("links to its sheet, under its street and town", () => {
    render(listOf([housing("a", { status: "visited" })]));
    const link = screen.getByRole("link", { name: "7 Rue du Lac a" });
    expect(link.getAttribute("href")).toBe("#logements/a");
    expect(rows()[0].textContent).toContain("Ville-sur-Lac");
    expect(rows()[0].textContent).toContain("Visité");
  });

  it("names each person and says who is over their limit", () => {
    render(listOf([housing("a", {}, { inZone: false, timeToWork1Minutes: 34 })]));
    const text = rows()[0].textContent;
    expect(text).toContain("Léa : 34 min");
    expect(text).toContain("Lieu 2 : 20 min");
    expect(text).toContain("4 min de trop pour Léa");
  });

  it("compares its price, and gives the aids once the questions are answered", async () => {
    const home = housing("a", { price: 420_000, surface: 58 }, { isNew: true });
    const { rerender } = render(listOf([home]));
    await screen.findByText(/en dessous des ventes neuves voisines/);
    expect(within(rows()[0]).getByText(/^420.000.€$/)).toBeTruthy();
    expect(textOf(rows()[0])).toContain("Ville-sur-Lac · 58 m² · Neuf");
    expect(rows()[0].textContent).not.toMatch(/taux zéro/);
    rerender(listOf([home], { answers: COUPLE }));
    await waitFor(() => expect(textOf(rows()[0])).toContain("Prêt à taux zéro : 90 000 €"));
  });

  it("has neither for a rent", async () => {
    render(listOf([housing("a", { price: 1250, surface: 58 })], { answers: COUPLE }));
    await vi.waitFor(() => expect(aidPlace).toHaveBeenCalled());
    expect(rows()[0].textContent).not.toMatch(/ventes|taux zéro/);
  });

  it("is a rent for those who rent, whatever its price", () => {
    vi.mocked(aidPlace).mockClear();
    vi.mocked(pricesAround).mockClear();
    const homes = [housing("a", { price: 1250 }), housing("b", { price: 60_000, surface: 58 })];
    render(listOf(homes, { answers: COUPLE, goal: "rent" }));
    expect(textOf(rows()[0])).toContain("1 250 € par mois");
    expect(rows()[1].textContent).not.toMatch(/ventes|taux zéro/);
    expect(screen.getByRole("option", { name: "Loyer" })).toBeTruthy();
    expect(aidPlace).not.toHaveBeenCalled();
    expect(pricesAround).not.toHaveBeenCalled();
  });

  it("does not show old times, and can compute them again", async () => {
    const onRecompute = vi.fn(async () => "Le service ne répond pas.");
    const old = housing("a", {}, { timesOutdated: true });
    const { rerender } = render(listOf([old], { onRecompute }));
    expect(rows()[0].textContent).not.toContain("10 min");
    fireEvent.click(screen.getByRole("button", { name: /^Recalculer : 7 Rue du Lac a/ }));
    expect(onRecompute).toHaveBeenCalledWith(old);
    expect((await screen.findByRole("alert")).textContent).toBe("Le service ne répond pas.");
    rerender(listOf([old], { onRecompute, hasZone: false }));
    expect(screen.queryByRole("button", { name: /^Recalculer/ })).toBeNull();
  });
});

describe("the list", () => {
  const timed = (id: string, times: [number, number], details: Partial<HousingDetails> = {}) =>
    housing(id, details, { timeToWork1Minutes: times[0], timeToWork2Minutes: times[1] });
  const sortBy = (label: string) => {
    const select = screen.getByLabelText("Trier par") as HTMLSelectElement;
    const option = [...select.options].find((o) => o.textContent === label)!;
    fireEvent.change(select, { target: { value: option.value } });
  };
  const named = (...ids: string[]) => ids.map((id) => `7 Rue du Lac ${id}`);

  it("starts with the fairest trips until another order is picked", () => {
    render(listOf([timed("a", [30, 30]), timed("b", [5, 25]), timed("c", [20, 21])]));
    expect(screen.getByRole("heading", { name: "3 logements" })).toBeTruthy();
    expect(streets()).toEqual(named("a", "c", "b"));
    sortBy("Ordre d'ajout");
    expect(streets()).toEqual(named("a", "b", "c"));
    sortBy("Trajet total");
    expect(streets()).toEqual(named("b", "c", "a"));
  });

  it("offers no sorting for a single housing", () => {
    render(listOf([housing("a")]));
    expect(screen.getByRole("heading", { name: "1 logement" })).toBeTruthy();
    expect(screen.queryByLabelText("Trier par")).toBeNull();
  });

  it("says how to start when it is empty, and nothing of it when it could not be loaded", () => {
    const { rerender } = render(listOf([]));
    expect(screen.getByText(/vous la retrouverez ici/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Tester" }).getAttribute("href")).toBe("#tester");
    expect(screen.queryByText("The form")).toBeNull();
    rerender(listOf([], { error: "Pas chargé." }));
    expect(screen.getByRole("alert").textContent).toBe("Pas chargé.");
    expect(screen.queryByText(/vous la retrouverez ici/)).toBeNull();
  });

  it("has the form to test another one beside the map", () => {
    render(listOf([housing("a")], { isBesideMap: true }));
    expect(screen.getByText("The form")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Tester" })).toBeNull();
  });

  it("keeps the open one in sight, then goes on from there", () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.querySelector("a")!.textContent!);
    };
    const [a, b] = [housing("a", { price: 900 }), housing("b", { price: 1000 })];
    const { rerender } = render(listOf([a, b]));
    sortBy("Prix");
    expect(scrolled).toEqual([]);
    rerender(listOf([a, b], { openedId: "a" }));
    expect(screen.getByRole("link", { current: true }).textContent).toBe("7 Rue du Lac a");
    rerender(listOf([housing("a", { price: 2000 }), b], { openedId: "a" }));
    expect(streets()).toEqual(named("b", "a"));
    expect(scrolled).toEqual(named("a", "a"));
    rerender(listOf([a, b], { closedId: "a" }));
    expect(document.activeElement?.textContent).toBe("7 Rue du Lac a");
  });
});

describe("a finger on a housing", () => {
  const front = () => rows()[0].querySelector("[data-front]")!;
  const slide = async (status: HousingDetails["status"], distance: number) => {
    const onStatus = vi.fn();
    const home = housing("a", { status });
    render(listOf([home], { onStatus }));
    drag(front(), [distance, 0]);
    // The row moves first.
    await new Promise((resolve) => setTimeout(resolve, 300));
    cleanup();
    return onStatus.mock.calls.map(([slid, next]) => [slid === home, next]);
  };

  it("goes one step further to the right, and is rejected to the left", async () => {
    expect(await slide(null, 120)).toEqual([[true, "to_contact"]]);
    expect(await slide("visited", 120)).toEqual([[true, "applied"]]);
    expect(await slide("rejected", 120)).toEqual([[true, null]]);
    expect(await slide("visited", -120)).toEqual([[true, "rejected"]]);
  });

  it("does nothing when it is let go too soon, or where there is nothing more", async () => {
    expect(await slide(null, 90)).toEqual([]);
    expect(await slide("applied", 160)).toEqual([]);
    expect(await slide("rejected", -160)).toEqual([]);
  });

  it("says what comes on each side, only while it slides", () => {
    render(listOf([housing("a", { status: "to_contact" })]));
    expect(screen.queryByText("Visite prévue")).toBeNull();
    press(front());
    move(front(), [240, 200]);
    expect(screen.getByText("Visite prévue")).toBeTruthy();
    expect(rows()[0].hasAttribute("data-far")).toBe(false);
    move(front(), [310, 200]);
    expect(rows()[0].hasAttribute("data-far")).toBe(true);
    lift(front());
  });

  it("opens its menu when it stays, as a right click does", () => {
    const onMenu = vi.fn();
    render(listOf([housing("a")], { onMenu }));
    expect(fireEvent.contextMenu(front())).toBe(false);
    expect(onMenu.mock.calls).toEqual([["a"]]);
  });

  describe("the first time", () => {
    const onPhone = (over: Record<string, boolean> = {}) =>
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: { "(pointer: coarse)": true, ...over }[query] ?? false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
    const moving = () => document.querySelector("[data-showing]")?.querySelector("a")?.textContent;
    beforeEach(() => localStorage.clear());
    afterEach(() => vi.unstubAllGlobals());

    it("moves by itself to show both sides, once", () => {
      onPhone();
      const list = listOf([housing("a", { status: "applied" }), housing("b")]);
      render(list);
      // The first one with something on both sides.
      expect(moving()).toBe("7 Rue du Lac b");
      // As React names it without a real browser.
      const end = new Event("webkitAnimationEnd", { bubbles: true });
      fireEvent(document.querySelector("[data-showing] [data-front]")!, end);
      expect(moving()).toBeUndefined();
      cleanup();
      render(list);
      expect(moving()).toBeUndefined();
    });

    it("waits until the list is on screen", () => {
      onPhone();
      const { rerender } = render(listOf([housing("a")], { isShown: false }));
      expect(moving()).toBeUndefined();
      rerender(listOf([housing("a")]));
      expect(moving()).toBe("7 Rue du Lac a");
    });

    it("stays still with a mouse, or when moves are not wanted", () => {
      onPhone({ "(pointer: coarse)": false });
      render(listOf([housing("a")]));
      expect(moving()).toBeUndefined();
      cleanup();
      onPhone({ "(prefers-reduced-motion: reduce)": true });
      render(listOf([housing("a")]));
      expect(moving()).toBeUndefined();
    });
  });
});
