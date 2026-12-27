import { useMemo, useSyncExternalStore } from "react";
import { QUESTIONS } from "./buyer";

// About one housing.
const TOPICS = ["trajets", "prix", "aides", "ecoles", "autour", "lieux", "annonce"] as const;
export type Topic = (typeof TOPICS)[number];

const PROJECT_PAGES = ["trajets", "aides", "autour"] as const;
export type ProjectPage = (typeof PROJECT_PAGES)[number];

// Within the aids to buy: the answers given, or one question.
const AIDS_STEPS = ["reponses", ...QUESTIONS] as const;
export type AidsStep = (typeof AIDS_STEPS)[number];

// What is on screen. `home` is the id of a housing: the one chosen on the map, or whose sheet
// is open.
export type View =
  | { space: "map"; home?: string }
  | { space: "homes"; home?: string; topic?: Topic; step?: AidsStep }
  | { space: "test" }
  | { space: "project"; page?: ProjectPage; step?: AidsStep };

const SPACES = { map: "carte", homes: "logements", test: "tester", project: "projet" } as const;

// Kept in the address, so that the Back button of the phone goes up one screen.
export function viewHash(view: View): string {
  const parts = [
    SPACES[view.space],
    "home" in view && view.home,
    "topic" in view && view.topic,
    "page" in view && view.page,
    "step" in view && view.step,
  ];
  return `#${parts.filter(Boolean).join("/")}`;
}

function withStep<V extends View>(view: V, subject: string | undefined, name: string): V {
  const step = subject === "aides" && AIDS_STEPS.find((known) => known === name);
  return step ? { ...view, step } : view;
}

export function parseView(hash: string): View {
  const [space, first, second, third] = hash.slice(1).split("/");
  const home = first || undefined;
  switch (space) {
    case SPACES.homes: {
      const topic = TOPICS.find((name) => name === second);
      return withStep({ space: "homes", ...(home && { home, ...(topic && { topic }) }) }, topic, third);
    }
    case SPACES.test:
      return { space: "test" };
    case SPACES.project: {
      const page = PROJECT_PAGES.find((name) => name === first);
      return withStep({ space: "project", ...(page && { page }) }, page, second);
    }
    case SPACES.map:
      return { space: "map", ...(home && { home }) };
    default:
      return { space: "map" };
  }
}

export function parentOf(view: View): View | null {
  if (view.space === "test") return { space: "homes" };
  if ("step" in view) {
    const { step, ...aids } = view;
    // From a housing, the answers are over what they give.
    return aids.space === "homes" && step !== "reponses" ? { ...aids, step: "reponses" } : aids;
  }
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

export const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);

export function useView(): View {
  const hash = useHash();
  return useMemo(() => parseView(hash), [hash]);
}

// The screens that led to this one, the last one just before it.
const trail = (): string[] => window.history.state?.trail ?? [];
// More than anyone goes through at once, and less than what browsers keep.
const TRAIL_LENGTH = 20;

// `from` is how the screen that is left is known. Null when there is no reason to come back to it.
export function openHash(hash: string, from: string | null): void {
  if (hash === window.location.hash) return;
  if (from === null) {
    window.history.replaceState({ trail: trail() }, "", hash);
  } else {
    window.history.pushState({ trail: [...trail(), from].slice(-TRAIL_LENGTH) }, "", hash);
  }
  listeners.forEach((listener) => listener());
}

export function go(view: View, { replace = false } = {}): void {
  openHash(viewHash(view), replace ? null : viewHash(currentView()));
}

// The same as the Back button when that is where this screen was opened from.
export function goUp(): void {
  const parent = parentOf(currentView());
  if (!parent) return;
  if (trail().at(-1) === viewHash(parent)) window.history.back();
  else go(parent, { replace: true });
}

// A sheet covers what it was opened from: the map, or the list.
export function isSheetOverMap(): boolean {
  const view = currentView();
  return view.space === "homes" && trail().at(-1) === viewHash({ space: "map", home: view.home });
}

export function leaveSheet(): void {
  if (isSheetOverMap()) window.history.back();
  else goUp();
}

// Leaves all the screens opened since, so that Back does not go through them again.
export function backToHash(hash: string): void {
  const known = trail();
  const index = known.lastIndexOf(hash);
  if (index >= 0) window.history.go(index - known.length);
  else openHash(hash, null);
}

export const goBackTo = (view: View) => backToHash(viewHash(view));
