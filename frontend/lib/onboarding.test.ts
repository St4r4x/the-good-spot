// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { keepAnswers, NO_ANSWERS, openStep, readAnswers, type FirstAnswers } from "./onboarding";

beforeEach(() => sessionStorage.clear());

const work = { name1: "Léa", address1: "1 rue A", address2: "2 rue B" };
const answers = (over: Partial<FirstAnswers> = {}): FirstAnswers => ({
  ...NO_ANSWERS,
  goal: "buy",
  search: { ...NO_ANSWERS.search, ...work },
  ...over,
});

it("opens the question asked for, once those before are answered", () => {
  expect(openStep("", NO_ANSWERS)).toBe("projet");
  expect(openStep("#quartier", NO_ANSWERS)).toBe("projet");
  expect(openStep("#quartier", answers({ search: NO_ANSWERS.search }))).toBe("travail");
  expect(openStep("#quartier", answers())).toBe("quartier");
  expect(openStep("#trajets", answers())).toBe("trajets");
  expect(openStep("#autre", answers())).toBe("projet");
  const search = { ...answers().search, modes: [] };
  expect(openStep("#quartier", answers({ search }))).toBe("trajets");
});

it("finds the answers again after a reload, and forgets them once saved", () => {
  expect(readAnswers("u1")).toEqual(NO_ANSWERS);
  keepAnswers("u1", answers());
  expect(readAnswers("u1")).toEqual(answers());
  expect(readAnswers("u2")).toEqual(NO_ANSWERS);
  keepAnswers("u1", null);
  expect(readAnswers("u1")).toEqual(NO_ANSWERS);
  sessionStorage.setItem("first-answers-u1", "{oops");
  expect(readAnswers("u1")).toEqual(NO_ANSWERS);
});
