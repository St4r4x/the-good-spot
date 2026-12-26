// @vitest-environment jsdom
import { PlaceCard } from "@/components/place-card";
import type { Poi } from "@/lib/api";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

const poi = (over: Partial<Poi> = {}): Poi => ({
  lat: 48.85,
  lon: 2.35,
  name: "Le Lac",
  group: "grocery",
  ...over,
});
const links = () => screen.queryAllByRole("link").map((a) => a.textContent);

describe("PlaceCard", () => {
  it("shows the address, the hours and how to reach a place", () => {
    const { container } = render(
      <PlaceCard
        poi={poi()}
        details={{
          address: "12 Rue du Lac",
          hours: [
            ["Lun – sam", "8 h – 20 h"],
            ["Dim", "fermé"],
          ],
          phone: "01 02 03 04 05",
          web: "https://lac.example/",
        }}
      />
    );
    expect(container.textContent).toContain("Le LacÉpicerie · 12 Rue du Lac");
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Lun – sam : 8 h – 20 hDim : ferméHoraires indicatifs",
    ]);
    expect(links()).toEqual(["Site web", "Appeler", "Avis et photos"]);
    expect(screen.getByRole("link", { name: "Appeler" }).getAttribute("href")).toBe("tel:0102030405");
    const web = screen.getByRole("link", { name: "Site web" });
    expect(web.getAttribute("href")).toBe("https://lac.example/");
    expect(web.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("does with its name alone", () => {
    const { container } = render(<PlaceCard poi={poi()} />);
    expect(container.textContent).toBe("Le LacÉpicerieAvis et photos");
  });

  it("is called by its type when it has no name", () => {
    const { container } = render(<PlaceCard poi={poi({ name: null, group: "playground" })} />);
    expect(container.textContent).toBe("Aire de jeuxVoir sur Google Maps");
  });

  it("names the sports of a pitch, and has no link for a bus stop", () => {
    const { container } = render(<PlaceCard poi={poi({ group: "sport", sport: "tennis;padel" })} />);
    expect(container.textContent).toContain("Tennis, Padel");
    cleanup();
    render(<PlaceCard poi={poi({ group: "public_transport" })} />);
    expect(links()).toEqual([]);
  });
});
