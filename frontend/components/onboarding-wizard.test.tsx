// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OnboardingWizard } from "./onboarding-wizard";

const { push, upsert } = vi.hoisted(() => ({
  push: vi.fn(),
  upsert: vi.fn<(table: string, row: object) => { error: object | null }>(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/supabase/client", () => ({
  supabase: { from: (table: string) => ({ upsert: async (row: object) => upsert(table, row) }) },
}));

beforeEach(() => {
  push.mockClear();
  upsert.mockReset().mockReturnValue({ error: null });
});
afterEach(cleanup);

function fillBothSteps() {
  render(<OnboardingWizard userId="u1" />);
  const fill = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill(/^Votre prénom/, "Léa");
  fill(/^Son prénom/, "Karim");
  fill("Lieu de travail 1", "1 rue A");
  fill("Lieu de travail 2", "2 rue B");
  fireEvent.click(screen.getByRole("button", { name: "Continuer" }));
  fill("Temps de trajet max", "25");
  fireEvent.click(screen.getByRole("button", { name: "Voir notre zone" }));
}

it("saves the profile and the search in two steps, then opens the map", async () => {
  fillBothSteps();
  await waitFor(() => expect(push).toHaveBeenCalledWith("/app"));
  expect(upsert.mock.calls).toEqual([
    ["profiles", { user_id: "u1", first_name: "Léa" }],
    [
      "workplaces",
      expect.objectContaining({ name1: "Léa", name2: "Karim", address1: "1 rue A", minutes: 25 }),
    ],
  ]);
});

it("stays there and says so when saving fails", async () => {
  upsert.mockReturnValue({ error: { message: "boom" } });
  fillBothSteps();
  expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistrée/);
  expect(push).not.toHaveBeenCalled();
});
