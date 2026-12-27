// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { auth, url } = vi.hoisted(() => ({
  auth: {
    getSession: vi.fn(async () => ({ data: { session: null } })),
    signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
    resend: vi.fn(async (): Promise<{ error: object | null }> => ({ error: null })),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    signInWithOAuth: vi.fn(async () => ({ error: null })),
  },
  url: { search: "" },
}));

vi.mock("@/lib/supabase/client", () => ({ supabase: { auth } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(url.search),
}));

async function open(search: string) {
  url.search = search;
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://x.github.io/the-good-spot");
  const { LoginFormFromUrl } = await import("./login-form");
  render(<LoginFormFromUrl />);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const title = () => screen.getByRole("heading").textContent;
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const BASE = `${window.location.origin}/the-good-spot`;

it("opens on what the link asked for", async () => {
  await open("");
  expect(title()).toBe("Content de vous revoir");
  cleanup();
  await open("mode=inscription");
  expect(title()).toBe("D'abord, un compte");
  cleanup();
  await open("mode=oubli");
  expect(title()).toBe("Mot de passe oublié");
  cleanup();
  await open("mode=toString");
  expect(title()).toBe("Content de vous revoir");
});

it("comes back to the map after Google", async () => {
  await open("");
  fireEvent.click(screen.getByRole("button", { name: /Google/ }));
  await waitFor(() =>
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: `${BASE}/app/` },
    })
  );
});

it("comes back to the site from the emails", async () => {
  await open("mode=inscription");
  type("Email", "a@b.fr");
  type("Mot de passe", "secret-secret");
  fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
  await waitFor(() =>
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "a@b.fr",
      password: "secret-secret",
      options: { emailRedirectTo: `${BASE}/app/` },
    })
  );
  cleanup();

  await open("mode=oubli");
  type("Email", "a@b.fr");
  fireEvent.click(screen.getByRole("button", { name: "Envoyer le lien" }));
  await waitFor(() =>
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.fr", {
      redirectTo: `${BASE}/reset-password/`,
    })
  );
});

it("says which email to open, and can send it again or correct the address", async () => {
  await open("mode=inscription");
  type("Email", "a@b.fr");
  type("Mot de passe", "secret-secret");
  fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
  const sent = await screen.findByRole("heading", { name: "Ouvrez l'email que nous venons d'envoyer" });
  expect(document.activeElement).toBe(sent);
  expect(screen.getByText("a@b.fr")).toBeTruthy();
  expect(screen.queryByLabelText("Mot de passe")).toBeNull();

  const resend = () => fireEvent.click(screen.getByRole("button", { name: "Renvoyer l'email" }));
  resend();
  expect((await screen.findByRole("status")).textContent).toBe("Email renvoyé.");
  expect(auth.resend).toHaveBeenCalledWith({
    type: "signup",
    email: "a@b.fr",
    options: { emailRedirectTo: `${BASE}/app/` },
  });
  auth.resend.mockResolvedValueOnce({ error: { code: "over_email_send_rate_limit" } });
  resend();
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Changer d'adresse" }));
  expect(title()).toBe("D'abord, un compte");
  expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("a@b.fr");
});
