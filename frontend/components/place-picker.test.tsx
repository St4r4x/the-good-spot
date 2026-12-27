// @vitest-environment jsdom
import type { PlaceMapProps } from "@/components/map/place-map";
import { placeNear, type HomePlace } from "@/lib/home-place";
import { unreadListing, type Listing } from "@/lib/listing";
import { findTownArea, townOutline } from "@/lib/town";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { housing, textOf } from "./housing-fixtures";
import { HousingPlace } from "./housing-place";
import { ListingPlace } from "./listing-place";

const { map } = vi.hoisted(() => ({ map: { props: {} as PlaceMapProps } }));
vi.mock("next/dynamic", () => ({
  default: () => (props: PlaceMapProps) => {
    map.props = props;
    return null;
  },
}));
vi.mock("@/lib/home-place", async (original) => ({
  ...(await original<typeof import("@/lib/home-place")>()),
  placeNear: vi.fn(),
}));
vi.mock("@/lib/town", async (original) => ({
  ...(await original<typeof import("@/lib/town")>()),
  findTownArea: vi.fn(),
  townOutline: vi.fn(),
}));
vi.mock("@/lib/transit", async (original) => ({
  ...(await original<typeof import("@/lib/transit")>()),
  fetchTransit: async () => ({
    lines: [{ name: "4", mode: "metro", color: "#000000", paths: [] }],
    stations: [{ name: "Port", lat: 48.851, lon: 2.25, lines: [0] }],
  }),
}));

const TOWN = { code: "92999", name: "Ville-sur-Lac", lat: 48.85, lon: 2.25 };
const PLACE: HomePlace = {
  address: "7 Rue du Lac, 92999 Ville-sur-Lac, France",
  lat: 48.852,
  lon: 2.252,
  townCode: "92999",
  meters: 180,
};
const LISTING: Listing = {
  url: "https://www.bienici.com/annonce/agence-123",
  price: 395_000,
  surface: 52,
  isNew: false,
  town: "Ville-sur-Lac",
  postcode: "92999",
  place: null,
};
const address = (type: string, name: string, over: object = {}) => ({
  geometry: { coordinates: [2.253, 48.853] },
  properties: { type, name, postcode: "92999", city: "Ville-sur-Lac", citycode: "92999", score: 0.8, ...over },
});

const onTest = vi.fn<(place: HomePlace) => Promise<string | null>>();
let addresses: object[];
beforeEach(() => {
  window.history.replaceState(null, "", "/app/");
  map.props = {} as PlaceMapProps;
  onTest.mockReset().mockResolvedValue(null);
  vi.mocked(placeNear).mockReset().mockImplementation(async (_, meters) => ({ ...PLACE, meters }));
  vi.mocked(findTownArea).mockReset().mockResolvedValue({ town: TOWN, outline: null });
  vi.mocked(townOutline).mockReset().mockResolvedValue(null);
  addresses = [];
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json({ features: url.includes("index=address") ? addresses : [] })
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const people = [
  { label: "Léa", inSentence: "Léa", initial: "L" },
  { label: "Karim", inSentence: "Karim", initial: "K" },
] as Parameters<typeof ListingPlace>[0]["people"];
const placing = { zone: null, isInside: (): [boolean, boolean] => [true, false], people };

const show = async (listing: Listing = LISTING, problem: string | null = null) => {
  render(<ListingPlace {...placing} {...{ listing, problem, onTest }} parent={{ space: "test" }} />);
  await act(async () => {});
};
const said = () => textOf(document.body);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const field = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Rue, métro ou école" });
const search = (text: string) => {
  fireEvent.focus(field());
  fireEvent.change(field(), { target: { value: text } });
};
const choose = async (name: RegExp) => fireEvent.click(await screen.findByRole("option", { name }));
const land = (over: object = {}) =>
  act(async () => map.props.onLand({ lat: 48.853, lon: 2.253, zoom: 16, isMoved: true, ...over }));

describe("saying where the housing of a listing is", () => {
  it("starts from what the listing says", async () => {
    await show();
    expect(screen.getByRole("heading", { name: "Où est ce logement ?" })).toBe(document.activeElement);
    expect(said()).toContain("L'annonce dit : 395 000 €, 52 m², Ville-sur-Lac.");
    expect(vi.mocked(findTownArea).mock.calls).toEqual([["Ville-sur-Lac", "92999"]]);
    expect(said()).toContain("Quelque part à Ville-sur-Lac");
    expect(map.props.aim).toEqual({ lat: 48.85, lon: 2.25, zoom: 14 });
    expect(map.props.meters).toBeNull();
    expect(screen.getByRole("link", { name: "Changer d'annonce" }).getAttribute("href")).toBe("#tester");
  });

  it("offers the stations of the town before anything is typed", async () => {
    await show();
    fireEvent.focus(field());
    await choose(/^Port/);
    expect(field().value).toBe("Port");
    await waitFor(() => expect(said()).toContain("vers Port (métro), à 300 m près"));
    expect(map.props).toMatchObject({ aim: { lat: 48.851, lon: 2.25 }, meters: 300 });
    expect(said()).toContain("Près du 7 Rue du Lac");
    expect(said()).toContain("Assez près pour Léa, trop loin pour Karim");
    press("Tester ici");
    await waitFor(() => expect(onTest.mock.calls).toEqual([[{ ...PLACE, meters: 300 }]]));
  });

  it("does not take the map from the hand that moves it when the town is found", async () => {
    let find!: (area: { town: typeof TOWN; outline: null }) => void;
    vi.mocked(findTownArea).mockReturnValue(new Promise((resolve) => (find = resolve)));
    await show();
    const { aim } = map.props;
    act(() => map.props.onLift());
    await act(async () => find({ town: TOWN, outline: null }));
    expect(map.props.aim).toBe(aim);
    await land();
    expect(said()).toContain("Ville-sur-Lac · dans le cercle, à 90 m près");
  });

  it("follows the map under the pin, the closer the more precise", async () => {
    await show();
    act(() => map.props.onLift());
    await land();
    expect(placeNear).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 48.853 }), 90);
    expect(said()).toContain("Ville-sur-Lac · dans le cercle, à 90 m près");
    await land({ zoom: 18, isMoved: false });
    expect(said()).toContain("à 30 m près");
    expect(map.props.meters).toBe(30);
    // Going nowhere is not an answer.
    await act(async () => map.props.onLand(null));
    expect(placeNear).toHaveBeenCalledTimes(2);
  });

  it("does not take a closer look at the town for an answer", async () => {
    await show();
    await land({ isMoved: false });
    expect(said()).toContain("Quelque part à Ville-sur-Lac");
    expect(placeNear).not.toHaveBeenCalled();
  });

  it("takes an address with its number as exact, even from closer", async () => {
    addresses = [address("housenumber", "9 Rue du Lac")];
    await show();
    search("9 rue du lac");
    // The first one, when it is not pointed at.
    await screen.findByRole("option");
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(said()).toContain("9 Rue du LacVille-sur-Lac · adresse exacte");
    expect(map.props.meters).toBeNull();
    await land({ zoom: 19, isMoved: false });
    press("Tester cette adresse");
    await waitFor(() => expect(onTest).toHaveBeenCalled());
    expect(onTest.mock.calls[0][0]).toMatchObject({ address: "9 Rue du Lac, 92999 Ville-sur-Lac, France", meters: null });
  });

  it("forgets what was searched once the map is moved", async () => {
    addresses = [address("street", "Rue du Lac")];
    await show();
    search("rue du lac");
    await choose(/^Rue du Lac/);
    await waitFor(() => expect(said()).toContain("dans le cercle, à 200 m près"));
    await land();
    expect(field().value).toBe("");
  });

  it("can go on with the town alone", async () => {
    await show();
    onTest.mockResolvedValueOnce("Le service ne répond pas.");
    press("Je n'en sais pas plus");
    expect((await screen.findByRole("alert")).textContent).toBe("Le service ne répond pas.");
    expect(placeNear).toHaveBeenCalledWith(TOWN, 1000);
    press("Je n'en sais pas plus");
    await waitFor(() => expect(onTest).toHaveBeenCalledTimes(2));
    expect(onTest.mock.calls[1]).toEqual([{ ...PLACE, meters: 1000 }]);
  });

  it("can come back to the town alone", async () => {
    await show();
    await land();
    expect(screen.queryByRole("button", { name: "Je n'en sais pas plus" })).toBeNull();
    fireEvent.focus(field());
    await choose(/Toute la ville/);
    expect(said()).toContain("Quelque part à Ville-sur-Lac");
    expect(map.props).toMatchObject({ aim: { lat: 48.85, lon: 2.25, zoom: 14 }, meters: null });
    expect(screen.getByRole("button", { name: "Je n'en sais pas plus" })).toBeTruthy();
    fireEvent.focus(field());
    await screen.findByRole("option", { name: /^Port/ });
    expect(screen.queryByRole("option", { name: /Toute la ville/ })).toBeNull();
  });

  it("warns about another town than the one of the listing", async () => {
    vi.mocked(placeNear).mockResolvedValue({
      ...PLACE,
      address: "3 Rue du Bois, 92998 Lac-le-Vieux, France",
      townCode: "92998",
    });
    await show();
    await land();
    expect(said()).toContain("L'annonce dit Ville-sur-Lac, pas Lac-le-Vieux.");
    expect(said()).not.toContain("Assez près");
    expect(screen.getByRole("button", { name: "Tester ici" })).toBeTruthy();
  });

  it("says when there is no address, or when it could not be looked for", async () => {
    vi.mocked(placeNear).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("HTTP 503"));
    await show();
    await land();
    expect(said()).toContain("Pas d'adresse ici");
    expect(screen.queryByRole("button", { name: /^Tester/ })).toBeNull();
    await land({ lat: 48.86 });
    expect(said()).toContain("L'adresse n'a pas pu être cherchée");
    press("Réessayer");
    await waitFor(() => expect(said()).toContain("Près du 7 Rue du Lac"));
    expect(placeNear).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 48.86 }), 90);
  });

  it("only keeps the answer about the last point", async () => {
    let answer: (place: HomePlace) => void = () => {};
    vi.mocked(placeNear).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await show();
    await land();
    // Faster than the answer: it is waited for.
    press("Tester ici");
    expect(onTest).not.toHaveBeenCalled();
    await act(async () => answer(PLACE));
    expect(onTest.mock.calls).toEqual([[PLACE]]);
  });

  it("starts from the place of the listing when it was not enough", async () => {
    const place = { ...PLACE, meters: 50 };
    await show({ ...LISTING, place }, "Réessayez.");
    expect(screen.getByRole("alert").textContent).toBe("Réessayez.");
    expect(said()).toContain("Ville-sur-Lac, à 50 m près.");
    expect(map.props).toMatchObject({ aim: { lat: 48.852, lon: 2.252, zoom: 17 }, meters: 50 });
    // The town came after, and did not move the map.
    press("Tester ici");
    await waitFor(() => expect(onTest.mock.calls).toEqual([[place]]));
  });

  it("covers every town for the other sites, and one once it is chosen", async () => {
    addresses = [address("municipality", "Ville-sur-Lac")];
    await show(unreadListing("https://www.autre-site.fr/annonce/1"));
    expect(findTownArea).not.toHaveBeenCalled();
    expect(said()).toContain("Les annonces de autre-site.fr ne se lisent pas d'ici.");
    expect(said()).toContain("Montrez l'endroit");
    expect(screen.queryByRole("button", { name: "Je n'en sais pas plus" })).toBeNull();
    search("ville-sur");
    await choose(/^Ville-sur-Lac/);
    expect(said()).toContain("Quelque part à Ville-sur-Lac");
    expect(field().value).toBe("");
    expect(map.props.aim).toMatchObject({ lat: 48.853, lon: 2.253 });
    press("Je n'en sais pas plus");
    await waitFor(() => expect(onTest).toHaveBeenCalled());
    // No listing says otherwise.
    expect(said()).not.toContain("L'annonce dit Ville");
  });

  it("says when nothing has that name, or when the search fails", async () => {
    await show();
    search("introuvable");
    expect((await screen.findByRole("status")).textContent).toContain("Rien de ce nom à Ville-sur-Lac ni ailleurs.");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
    search("introuvables");
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("ne répond pas"));
    press("Effacer");
    expect(field().value).toBe("");
    expect(await screen.findByRole("option", { name: /^Port/ })).toBeTruthy();
  });
});

describe("saying more about a housing that was tested", () => {
  const onRecompute = vi.fn(async () => null as string | null);
  const showHome = async (locationMeters: number) => {
    onRecompute.mockClear();
    window.history.replaceState(null, "", "#logements/a/adresse");
    render(<HousingPlace {...placing} housing={housing("a", {}, { locationMeters })} onRecompute={onRecompute} />);
    await act(async () => {});
  };

  it("starts from what is known", async () => {
    await showHome(50);
    expect(screen.getByRole("heading", { name: "Où est-il exactement ?" })).toBe(document.activeElement);
    expect(vi.mocked(findTownArea).mock.calls).toEqual([["Ville-sur-Lac", "92999"]]);
    expect(map.props).toMatchObject({ aim: { lat: 48.8, lon: 2.25 }, meters: 50 });
    expect(said()).toContain("Près du 7 Rue du Lac a");
    await land();
    press("C'est par ici");
    await waitFor(() => expect(onRecompute).toHaveBeenCalled());
    expect(onRecompute.mock.calls[0]).toMatchObject([{ id: "a" }, { address: PLACE.address, meters: 90 }]);
  });

  it("computes nothing when nothing changed", async () => {
    await showHome(50);
    press("C'est par ici");
    await waitFor(() => expect(window.location.hash).toBe("#logements/a"));
    expect(onRecompute).not.toHaveBeenCalled();
  });

  it("can leave it at the centre of the town", async () => {
    vi.mocked(placeNear).mockResolvedValue({ ...PLACE, address: housing("a").resolvedAddress, meters: 1000 });
    await showHome(1000);
    expect(said()).toContain("Quelque part à Ville-sur-Lac");
    press("Laisser au centre");
    await waitFor(() => expect(window.location.hash).toBe("#logements/a"));
    expect(onRecompute).not.toHaveBeenCalled();
  });
});
