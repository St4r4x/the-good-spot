import { useMemo, useSyncExternalStore } from "react";

// About one housing.
const TOPICS = ["trajets", "prix", "aides", "ecoles", "autour", "lieux", "annonce"] as const;
export type Topic = (typeof TOPICS)[number];

const PROJECT_PAGES = ["trajets", "aides", "autour"] as const;
export type ProjectPage = (typeof PROJECT_PAGES)[number];

// What is on screen. `home` is the id of a housing: the one chosen on the map, or whose sheet
// is open.
export type View =
  | { space: "map"; home?: string }
  | { space: "homes"; home?: string; topic?: Topic }
  | { space: "test" }
  | { space: "project"; page?: ProjectPage };

const SPACES = { map: "carte", homes: "logements", test: "tester", project: "projet" } as const;

// Kept in the address, so that the Back button of the phone goes up one screen.
export function viewHash(view: View): string {
  const parts = [
    SPACES[view.space],
    "home" in view && view.home,
    "topic" in view && view.topic,
    "page" in view && view.page,
  ];
  return `#${parts.filter(Boolean).join("/")}`;
}

export function parseView(hash: string): View {
  const [space, first, second] = hash.slice(1).split("/");
  const home = first || undefined;
  switch (space) {
    case SPACES.homes: {
      const topic = TOPICS.find((name) => name === second);
      return { space: "homes", ...(home && { home, ...(topic && { topic }) }) };
    }
    case SPACES.test:
      return { space: "test" };
    case SPACES.project: {
      const page = PROJECT_PAGES.find((name) => name === first);
      return { space: "project", ...(page && { page }) };
    }
    case SPACES.map:
      return { space: "map", ...(home && { home }) };
    default:
      return { space: "map" };
  }
}

export function parentOf(view: View): View | null {
  if (view.space === "test") return { space: "homes" };
  if (view.space === "project") return view.page ? { space: "project" } : null;
  if (!view.home) return null;
  if (view.space === "homes" && view.topic) return { space: "homes", home: view.home };
  return { space: view.space };
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

export const currentView = () => parseView(window.location.hash);

export function useView(): View {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseView(hash), [hash]);
}

// `replace` for a screen that there is no reason to come back to.
export function go(view: View, { replace = false } = {}): void {
  const hash = viewHash(view);
  if (hash === window.location.hash) return;
  if (replace) {
    window.history.replaceState({ from: window.history.state?.from }, "", hash);
  } else {
    window.history.pushState({ from: viewHash(currentView()) }, "", hash);
  }
  listeners.forEach((listener) => listener());
}

// The same as the Back button when that is where this screen was opened from.
export function goUp(): void {
  const parent = parentOf(currentView());
  if (!parent) return;
  if (window.history.state?.from === viewHash(parent)) window.history.back();
  else go(parent, { replace: true });
}
