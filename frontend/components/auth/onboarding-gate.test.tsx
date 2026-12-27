// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OnboardingGate } from "./onboarding-gate";

const { replace, rows, auth } = vi.hoisted(() => ({
  replace: vi.fn(),
  rows: {} as Record<string, { data: object | null; error: object | null }>,
  auth: { session: { user: { id: "u1" } } as object | null },
}));

vi.mock("next/navigation", () => {
  const router = { replace };
  return { useRouter: () => router };
});
vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: auth.session } }) },
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => rows[table] }) }),
    }),
  },
}));

beforeEach(() => {
  replace.mockClear();
  auth.session = { user: { id: "u1" } };
  rows.profiles = { data: null, error: null };
  rows.workplaces = { data: null, error: null };
});
afterEach(cleanup);

it("asks the questions of a new account", async () => {
  render(<OnboardingGate />);
  expect(await screen.findByText("Question 1 sur 4")).toBeTruthy();
  expect(replace).not.toHaveBeenCalled();
});

it("does not ask them again, nor when the account cannot be read", async () => {
  rows.profiles.data = {};
  rows.workplaces.data = {};
  render(<OnboardingGate />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/app"));
  cleanup();
  replace.mockClear();
  rows.workplaces = { data: null, error: {} };
  render(<OnboardingGate />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/app"));
  expect(screen.queryByText("Question 1 sur 4")).toBeNull();
});

it("has them sign in first", async () => {
  auth.session = null;
  render(<OnboardingGate />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
});
