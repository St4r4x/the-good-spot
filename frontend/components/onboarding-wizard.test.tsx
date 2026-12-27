// @vitest-environment jsdom
import { prepareIsochrone } from "@/lib/api";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OnboardingWizard } from "./onboarding-wizard";

const { replace, upsert } = vi.hoisted(() => ({
  replace: vi.fn(),
  upsert: vi.fn<(table: string, row: object) => { error: object | null }>(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/supabase/client", () => ({
  supabase: { from: (table: string) => ({ upsert: async (row: object) => upsert(table, row) }) },
}));
vi.mock("@/components/map/work-map", () => ({ WorkMap: () => <p>Où ils travaillent</p> }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  prepareIsochrone: vi.fn(),
}));

const LAC = {
  geometry: { coordinates: [2.33, 48.87] },
  properties: { type: "street", name: "Rue du Lac", postcode: "92999", city: "Ville-sur-Lac" },
};

beforeEach(() => {
  replace.mockClear();
  upsert.mockReset().mockReturnValue({ error: null });
  vi.mocked(prepareIsochrone).mockClear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/onboarding/");
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ features: [LAC] }) }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const start = () => render(<OnboardingWizard userId="u1" />);
const title = () => screen.getByRole("heading", { level: 1 }).textContent;
const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const alerts = () => screen.queryAllByRole("alert").map((alert) => alert.textContent);

async function answer(goal: string, addresses = ["1 rue A, 75001 Paris", "2 rue B, 75002 Paris"]) {
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(`^${goal}`) }));
  press("Continuer");
  fill(/^Votre prénom/, "Léa");
  fill(/^Son prénom/, "Karim");
  addresses.forEach((address, i) => fill(`Lieu de travail ${i + 1}`, address));
  press("Continuer");
  await screen.findByRole("heading", { name: "Combien de temps, et comment ?" });
}

it("asks four questions, then opens the map with all of it saved", async () => {
  start();
  expect(title()).toBe("Que cherchez-vous ?");
  expect(screen.getByText("Question 1 sur 4")).toBeTruthy();
  await answer("Louer");
  expect(screen.getByRole<HTMLInputElement>("radio", { name: "30 min" }).checked).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "20 min" }));
  press("Continuer");
  expect(title()).toBe("Qu'est-ce qui compte autour de chez vous ?");
  // Computed while they answer the last one.
  expect(vi.mocked(prepareIsochrone).mock.calls).toEqual([
    ["1 rue A, 75001 Paris", 20, "transit", "09:00"],
    ["2 rue B, 75002 Paris", 20, "transit", "09:00"],
  ]);
  press("Parc");
  press("École");
  press("Voir notre zone");
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/app"));
  expect(upsert.mock.calls).toEqual([
    ["profiles", { user_id: "u1", first_name: "Léa" }],
    [
      "workplaces",
      expect.objectContaining({
        name1: "Léa",
        name2: "Karim",
        address1: "1 rue A, 75001 Paris",
        minutes: 20,
        goal: "rent",
        default_poi_groups: ["parks", "school"],
      }),
    ],
  ]);
  expect(sessionStorage.length).toBe(0);
});

it("saves that they hesitate, and that nothing matters around", async () => {
  start();
  await answer("Nous hésitons");
  press("Continuer");
  press("Voir notre zone");
  await waitFor(() => expect(replace).toHaveBeenCalled());
  expect(upsert.mock.calls[1][1]).toMatchObject({ goal: null, default_poi_groups: [] });
});

it("says what is missing under each field, and goes to the first one", async () => {
  start();
  press("Continuer");
  expect(alerts()).toEqual(["Choisissez une réponse."]);
  fireEvent.click(screen.getByRole("radio", { name: /^Acheter/ }));
  expect(alerts()).toEqual([]);
  press("Continuer");
  press("Continuer");
  expect(alerts()).toEqual([
    "Indiquez votre prénom.",
    "Indiquez votre lieu de travail.",
    "Indiquez son lieu de travail.",
  ]);
  expect(document.activeElement).toBe(screen.getByLabelText(/^Votre prénom/));
  fill(/^Votre prénom/, "Léa");
  expect(alerts()).toHaveLength(2);
});

it("has the town chosen when an address could be in several", async () => {
  start();
  await expect(answer("Acheter", ["rue du lac", "2 rue B, 75002 Paris"])).rejects.toThrow();
  expect(alerts()).toEqual(["Choisissez dans la liste, ou ajoutez le code postal."]);
  const field = screen.getByLabelText("Lieu de travail 1");
  expect(document.activeElement).toBe(field);
  const list = await screen.findAllByRole("option", { name: /Rue du Lac/ });
  fireEvent.click(list[0]);
  expect(alerts()).toEqual([]);
  press("Continuer");
  expect(await screen.findByRole("heading", { name: "Combien de temps, et comment ?" })).toBeTruthy();
});

it("goes back one question at a time, with what was answered", async () => {
  start();
  await answer("Acheter");
  press("Retour");
  await waitFor(() => expect(title()).toBe("Où travaillez-vous, tous les deux ?"));
  expect(screen.getByLabelText<HTMLInputElement>("Lieu de travail 1").value).toBe("1 rue A, 75001 Paris");
  // The one of the phone.
  window.history.back();
  await waitFor(() => expect(title()).toBe("Que cherchez-vous ?"));
  expect(screen.getByRole<HTMLInputElement>("radio", { name: /^Acheter/ }).checked).toBe(true);
  expect(screen.queryByRole("button", { name: "Retour" })).toBeNull();
});

it("goes on where they were when the page was closed by the phone", async () => {
  start();
  await answer("Acheter");
  cleanup();
  start();
  expect(title()).toBe("Combien de temps, et comment ?");
  cleanup();
  sessionStorage.clear();
  start();
  expect(title()).toBe("Que cherchez-vous ?");
});

it("stays there and says so when saving fails", async () => {
  upsert.mockReturnValue({ error: { message: "boom" } });
  start();
  await answer("Acheter");
  press("Continuer");
  press("Voir notre zone");
  expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistrée/);
  expect(replace).not.toHaveBeenCalled();
});

it("shows the example, then where they work, beside the questions on a computer", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  start();
  expect(screen.getByRole("img", { name: /^Exemple sur une carte de Paris/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: /^Acheter/ }));
  press("Continuer");
  expect(await screen.findByText("Où ils travaillent")).toBeTruthy();
  expect(screen.queryByRole("img", { name: /^Exemple sur une carte de Paris/ })).toBeNull();
});
