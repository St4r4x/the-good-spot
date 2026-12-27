import type { PoiGroup } from "./api";
import { attempt } from "./attempt";
import type { Goal } from "./goal";
import { peopleErrors, travelErrors } from "./search-errors";
import type { Suggestion } from "./suggestions";
import { EMPTY_SEARCH, type SavedWorkplaces } from "./sync";

export const FIRST_STEPS = ["projet", "travail", "trajets", "quartier"] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

export type FirstAnswers = {
  // Null until they answer: hesitating is an answer too.
  goal: Goal | "both" | null;
  search: SavedWorkplaces;
  // The addresses chosen in the list, where they are on the map.
  chosen: [Suggestion | null, Suggestion | null];
  groups: PoiGroup[];
};

export const NO_ANSWERS: FirstAnswers = {
  goal: null,
  search: EMPTY_SEARCH,
  chosen: [null, null],
  groups: [],
};

const IS_ANSWERED: Record<FirstStep, (answers: FirstAnswers) => boolean> = {
  projet: ({ goal }) => goal !== null,
  travail: ({ search }) => !Object.keys(peopleErrors(search, true)).length,
  trajets: ({ search }) => !Object.keys(travelErrors(search)).length,
  quartier: () => true,
};

// The question of an address, or the first one before it that has no answer.
export function openStep(hash: string, answers: FirstAnswers): FirstStep {
  const asked = Math.max(0, FIRST_STEPS.indexOf(hash.slice(1) as FirstStep));
  return FIRST_STEPS.find((step, i) => i === asked || !IS_ANSWERED[step](answers))!;
}

const keyOf = (userId: string) => `first-answers-${userId}`;

// The answers given until now. A phone can close the site while they look for an address.
export function readAnswers(userId: string): FirstAnswers {
  return attempt(
    () => ({ ...NO_ANSWERS, ...JSON.parse(sessionStorage.getItem(keyOf(userId)) ?? "{}") }),
    NO_ANSWERS
  );
}

export function keepAnswers(userId: string, answers: FirstAnswers | null): void {
  attempt(() => {
    if (answers) sessionStorage.setItem(keyOf(userId), JSON.stringify(answers));
    else sessionStorage.removeItem(keyOf(userId));
  }, undefined);
}
