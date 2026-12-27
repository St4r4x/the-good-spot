// @vitest-environment jsdom
import { readListing, type Listing } from "@/lib/listing";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HousingForm } from "./housing-form";
import { textOf } from "./housing-fixtures";

vi.mock("@/lib/listing", async (original) => ({
  ...(await original<typeof import("@/lib/listing")>()),
  readListing: vi.fn(),
}));

const LINK = "https://www.bienici.com/annonce/agence-123";
const ADDRESS = "7 Rue du Lac, 92999 Ville-sur-Lac, France";
const LISTING: Listing = {
  url: LINK,
  price: 420_000,
  surface: 58,
  isNew: false,
  town: "Ville-sur-Lac",
  place: { address: ADDRESS, lat: 48.85, lon: 2.25, meters: 50 },
};

const onSubmit = vi.fn<(address: string, listing: Listing | null) => Promise<string | null>>();
const onKnown = vi.fn<(url: string) => boolean>();

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(readListing).mockReset().mockResolvedValue(LISTING);
  onSubmit.mockReset().mockResolvedValue(null);
  onKnown.mockReset().mockReturnValue(false);
});
afterEach(cleanup);

const show = (isPage = true) =>
  render(<HousingForm onSubmit={onSubmit} onKnown={onKnown} isPage={isPage} />);
const first = () => screen.getByLabelText<HTMLInputElement>("Lien ou adresse de l'annonce");
const second = () => screen.findByLabelText<HTMLInputElement>("Adresse du logement");
const submit = (field: HTMLInputElement, value: string) => {
  fireEvent.change(field, { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Tester" }));
};
const said = () => textOf(document.body);

describe("the form to test a housing", () => {
  it("takes an address", async () => {
    show();
    submit(first(), "7 rue du Lac");
    await waitFor(() => expect(first().value).toBe(""));
    expect(onSubmit.mock.calls).toEqual([["7 rue du Lac", null]]);
    expect(readListing).not.toHaveBeenCalled();
  });

  it("reads the listing of a link", async () => {
    show();
    submit(first(), `Voir ${LINK}?a=1`);
    await waitFor(() => expect(first().value).toBe(""));
    expect(vi.mocked(readListing).mock.calls).toEqual([[LINK]]);
    expect(onSubmit.mock.calls).toEqual([[ADDRESS, LISTING]]);
  });

  it("does not read again a listing that was added", async () => {
    onKnown.mockReturnValue(true);
    show();
    submit(first(), LINK);
    await waitFor(() => expect(first().value).toBe(""));
    expect(onKnown).toHaveBeenCalledWith(LINK);
    expect(readListing).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("asks for the address when the listing does not give it, and keeps the rest", async () => {
    const vague = { ...LISTING, place: null };
    vi.mocked(readListing).mockResolvedValue(vague);
    show();
    submit(first(), LINK);
    const field = await second();
    expect(document.activeElement).toBe(field);
    expect(said()).toContain("420 000 € · 58 m²");
    expect(said()).toContain("L'annonce ne dit pas où, à part Ville-sur-Lac.");
    submit(field, "9 rue du Lac");
    await waitFor(() => expect(onSubmit.mock.calls).toEqual([["9 rue du Lac", vague]]));
    expect(await screen.findByLabelText("Lien ou adresse de l'annonce")).toBeTruthy();
  });

  it("keeps the link when the listing could not be read", async () => {
    vi.mocked(readListing).mockRejectedValue(new Error("HTTP 404"));
    show();
    submit(first(), LINK);
    submit(await second(), "9 rue du Lac");
    expect(said()).toContain("n'a pas pu être lue");
    const nothing = { url: LINK, price: null, surface: null, isNew: false, town: null, place: null };
    await waitFor(() => expect(onSubmit.mock.calls).toEqual([["9 rue du Lac", nothing]]));
  });

  it("keeps the link of another site", async () => {
    show();
    submit(first(), "https://www.autre-site.fr/annonce/1");
    await second();
    expect(readListing).not.toHaveBeenCalled();
    expect(said()).toContain("www.autre-site.fr");
    fireEvent.click(screen.getByRole("button", { name: "Changer d'annonce" }));
    expect(first().value).toBe("");
    expect(document.activeElement).toBe(first());
  });

  it("can try again without reading the listing twice", async () => {
    onSubmit.mockResolvedValueOnce("Le service ne répond pas.");
    show();
    submit(first(), LINK);
    expect((await second()).value).toBe(ADDRESS);
    expect(screen.getByRole("alert").textContent).toBe("Le service ne répond pas.");
    expect(said()).toContain("L'annonce donne ce lieu à 50 m près.");
    expect(said()).not.toContain("ne dit pas où");
    fireEvent.click(screen.getByRole("button", { name: "Tester" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1]).toEqual([ADDRESS, LISTING]);
    expect(readListing).toHaveBeenCalledTimes(1);
  });

  it("keeps an address that was not found, to correct it", async () => {
    onSubmit.mockResolvedValue("Adresse introuvable");
    show();
    submit(first(), "7 rue du Lca");
    expect((await screen.findByRole("alert")).textContent).toBe("Adresse introuvable");
    expect(first().value).toBe("7 rue du Lca");
  });

  it("starts at once with what another app shared", async () => {
    sessionStorage.setItem("shared-listing", `Voir ${LINK}`);
    show();
    await waitFor(() => expect(onSubmit.mock.calls).toEqual([[ADDRESS, LISTING]]));
    expect(sessionStorage.length).toBe(0);
  });

  it("explains how to share, only on a page of its own", () => {
    const { unmount } = show();
    expect(screen.getByText("Collez-le ici : le prix, la surface et le lieu se remplissent.")).toBeTruthy();
    unmount();
    show(false);
    expect(screen.queryByRole("list")).toBeNull();
  });
});
