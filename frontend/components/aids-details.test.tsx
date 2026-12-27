// @vitest-environment jsdom
import { aidPlace } from "@/lib/aids";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AidsDetails } from "./aids-details";
import { COUPLE, housing, textOf } from "./housing-fixtures";

vi.mock("@/lib/aids", async (original) => ({
  ...(await original<typeof import("@/lib/aids")>()),
  aidPlace: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(aidPlace).mockResolvedValue({ zone: "Abis", districtMeters: 1676 });
});
afterEach(cleanup);

async function show(price: number, surface: number, isNew = false) {
  const { container } = render(
    <AidsDetails housing={housing("a", { price, surface }, { isNew })} answers={COUPLE} />
  );
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  return () => textOf(container);
}

describe("AidsDetails", () => {
  it("gives the amounts, then each aid", async () => {
    const text = await show(420_000, 58, true);
    expect(text()).toContain("Prêt à taux zéro (PTZ)90 000 €");
    expect(text()).toContain("Prêt Action Logementjusqu'à 30 000 €");
    expect(text()).toContain("Appartement neuf à 420 000 €, 2 personnes, 40 000 € d'apport");
    for (const title of ["Pour ce logement", "Pas accessible", "À chercher ailleurs"]) {
      expect(screen.getByRole("heading", { name: title })).toBeTruthy();
    }
    expect(text()).toContain("Le plus proche est à 1,7 km.");
    expect(screen.getByRole("link", { name: "conseiller ADIL" })).toBeTruthy();
  });

  it("opens the answers over the aids", async () => {
    await show(420_000, 58);
    const link = screen.getByRole("link", { name: "Modifier nos réponses" });
    expect(link.getAttribute("href")).toBe("#logements/a/aides/reponses");
  });

  it("says when the rules could not be loaded", async () => {
    vi.mocked(aidPlace).mockRejectedValue(new Error("HTTP 503"));
    await show(420_000, 58);
    expect(screen.getByRole("alert").textContent).toBe("Les aides n'ont pas pu être chargées.");
  });

  it("is not for a rent", async () => {
    expect((await show(1250, 58))()).toContain("pour l'achat d'un logement");
  });
});
