// @vitest-environment jsdom
import { NO_DETAILS } from "@/lib/housing-details";
import { schoolsOf, type HomeSchools as Found, type KnownSchool } from "@/lib/schools";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HomeSchools } from "./home-schools";
import { SchoolCard } from "./school-card";

vi.mock("@/lib/schools", async (original) => ({
  ...(await original<typeof import("@/lib/schools")>()),
  schoolsOf: vi.fn(),
}));

afterEach(cleanup);

const school = (name: string, over: Partial<KnownSchool> = {}) => ({
  id: name,
  name,
  lat: 48.8,
  lon: 2.25,
  type: "École élémentaire publique",
  address: "1 rue du Lac",
  town: "Ville-sur-Lac",
  meters: 280,
  ...over,
});

const FOUND: Found = {
  maternelle: { kind: "sector", schools: [school("Maternelle du Lac")], year: "2026-2027" },
  elementaire: { kind: "sector", schools: [school("Lac A"), school("Lac B")], year: "2026-2027" },
  college: { kind: "sector", schools: [school("Collège du Parc")] },
};

function renderFor(found: Promise<Found | null>) {
  vi.mocked(schoolsOf).mockReturnValue(found);
  const onShow = vi.fn();
  const housing = {
    id: "h1",
    lat: 48.8,
    lon: 2.25,
    inZone: true,
    resolvedAddress: "7 Rue du Lac",
    timeToWork1Minutes: 10,
    timeToWork2Minutes: 20,
    itineraries: [null, null] as [null, null],
    details: NO_DETAILS,
    isNew: false,
    locationMeters: null,
    placeTrips: {},
  };
  return { onShow, ...render(<HomeSchools housing={housing} onShow={onShow} />) };
}

describe("HomeSchools", () => {
  it("lists the school of each level, and shows one on the map", async () => {
    const { onShow, container } = renderFor(Promise.resolve(FOUND));
    fireEvent.click(await screen.findByRole("button", { name: /: Lac B$/ }));
    expect(onShow).toHaveBeenCalledWith(FOUND.elementaire.schools[1]);
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe(
      "Élémentaire, une de ces 2 écoles"
    );
    expect(screen.getByRole("button", { name: /^Maternelle à/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Collège à/ })).toBeTruthy();
    expect(container.textContent).toContain("280 m");
    expect(container.textContent).toContain("Secteurs publiés par la ville (2026-2027). À confirmer");
  });

  it("lists every collège of a street that several share", async () => {
    const college = { kind: "sector" as const, schools: [school("Parc A"), school("Parc B")] };
    renderFor(Promise.resolve({ ...FOUND, college }));
    expect(await screen.findByText("Collège, un de ces 2 collèges")).toBeTruthy();
  });

  it("does not present the nearest school as the one of the sector", async () => {
    const nearest = { kind: "nearest" as const, schools: [school("Maternelle du Lac")] };
    const { container } = renderFor(
      Promise.resolve({ ...FOUND, maternelle: nearest, elementaire: { kind: "nearest", schools: [] } })
    );
    await screen.findByText("Maternelle la plus proche");
    expect(container.textContent).toContain("Aucun établissement public dans la commune.");
    expect(container.textContent).not.toContain("Secteurs publiés par la ville");
    expect(screen.getByRole("link", { name: "Chercher les secteurs (Ville-sur-Lac)" }).getAttribute("href")).toContain(
      "Ville-sur-Lac"
    );
  });

  it("names a sector whose school is not known", async () => {
    const nearest = { kind: "nearest" as const, schools: [school("Lac A")], name: "Les Tilleuls" };
    const { container } = renderFor(Promise.resolve({ ...FOUND, elementaire: nearest }));
    await screen.findByText("Élémentaire la plus proche");
    expect(container.textContent).toContain("La ville ne précise pas celle du secteur « Les Tilleuls ».");
    expect(container.textContent).toContain("Secteurs publiés par la ville");
  });

  it("says when it does not load, or is not known at the address", async () => {
    renderFor(Promise.reject(new Error("offline")));
    expect((await screen.findByRole("alert")).textContent).toContain("n'ont pas pu être chargées");
    cleanup();
    renderFor(Promise.resolve(null));
    expect(await screen.findByText("Les écoles ne sont pas connues à cette adresse.")).toBeTruthy();
  });
});

describe("SchoolCard", () => {
  it("compares a school, and explains the social index", () => {
    const { container } = render(
      <SchoolCard
        school={school("Lac", {
          classSizes: { elementaire: [23.5, 22.8] },
          social: [93, 106],
          canteen: true,
          phone: "01 02 03 04 05",
        })}
      />
    );
    for (const text of [
      "École élémentaire publique · 1 rue du Lac",
      "23,5 élèves par classe",
      "Moyenne du département\u00a0: 22,8",
      "Milieu social : 93 (indice IPS)",
      "Moyenne des établissements de ce type\u00a0: 106. Décrit les familles, pas la qualité",
      "Cantine · Hors éducation prioritaire",
    ]) {
      expect(container.textContent).toContain(text);
    }
    expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual(["Appeler", "Avis et photos"]);
    expect(screen.getByRole("link", { name: "Appeler" }).getAttribute("href")).toBe("tel:0102030405");
  });

  it("does not speak of priority for the schools that cannot have it", () => {
    for (const type of ["Collège privé hors contrat", "Lycée public"]) {
      const { container } = render(<SchoolCard school={school("Lac", { type })} />);
      expect(container.textContent, type).not.toContain("prioritaire");
    }
  });

  it("leaves out an address that is not known", () => {
    const { container } = render(<SchoolCard school={school("Lac", { address: undefined })} />);
    expect(container.textContent).not.toContain("undefined");
    expect(screen.getByRole("link", { name: "Avis et photos" }).getAttribute("href")).toContain(
      "query=Lac%2C+Ville-sur-Lac"
    );
  });
});
