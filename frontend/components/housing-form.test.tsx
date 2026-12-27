// @vitest-environment jsdom
import { readListing, unreadListing, type Listing } from "@/lib/listing";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HousingForm } from "./housing-form";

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
  postcode: "92990",
  place: { address: ADDRESS, lat: 48.85, lon: 2.25, townCode: "92999", meters: 50 },
};

const onSubmit = vi.fn<(address: string, listing: Listing | null) => Promise<string | null>>();
const onKnown = vi.fn<(url: string) => boolean>();
const onPlace = vi.fn<(listing: Listing, problem: string | null) => void>();

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(readListing).mockReset().mockResolvedValue(LISTING);
  onSubmit.mockReset().mockResolvedValue(null);
  onKnown.mockReset().mockReturnValue(false);
  onPlace.mockReset();
});
afterEach(cleanup);

const show = (isPage = true) =>
  render(<HousingForm {...{ onSubmit, onKnown, onPlace, isPage }} />);
const first = () => screen.getByLabelText<HTMLInputElement>("Lien ou adresse de l'annonce");
const submit = (field: HTMLInputElement, value: string) => {
  fireEvent.change(field, { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Tester" }));
};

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

  it("leads to the other screen when the listing does not say where it is", async () => {
    const vague = { ...LISTING, place: null };
    vi.mocked(readListing).mockResolvedValue(vague);
    show();
    submit(first(), LINK);
    await waitFor(() => expect(onPlace.mock.calls).toEqual([[vague, null]]));
    expect(onSubmit).not.toHaveBeenCalled();
    // Ready for another one.
    await waitFor(() => expect(first().value).toBe(""));
  });

  it("keeps the link when the listing could not be read", async () => {
    vi.mocked(readListing).mockRejectedValue(new Error("HTTP 404"));
    show();
    submit(first(), LINK);
    await waitFor(() => expect(onPlace.mock.calls).toEqual([[unreadListing(LINK), null]]));
  });

  it("keeps the link of another site", async () => {
    show();
    submit(first(), "https://www.autre-site.fr/annonce/1");
    const nothing = unreadListing("https://www.autre-site.fr/annonce/1");
    await waitFor(() => expect(onPlace.mock.calls).toEqual([[nothing, null]]));
    expect(readListing).not.toHaveBeenCalled();
  });

  it("says what went wrong with the place of the listing on the other screen", async () => {
    onSubmit.mockResolvedValueOnce("Le service ne répond pas.");
    show();
    submit(first(), LINK);
    await waitFor(() => expect(onPlace.mock.calls).toEqual([[LISTING, "Le service ne répond pas."]]));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("takes the focus when they come back for another one", () => {
    const form = (takesFocus: boolean) => (
      <HousingForm {...{ onSubmit, onKnown, onPlace, takesFocus }} isPage={false} />
    );
    const { rerender } = render(form(false));
    expect(document.activeElement).toBe(document.body);
    rerender(form(true));
    expect(document.activeElement).toBe(first());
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
