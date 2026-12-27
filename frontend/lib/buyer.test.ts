import { describe, expect, it } from "vitest";
import {
  answerError,
  answersLabel,
  answersToForm,
  answersToRow,
  formToAnswers,
  incomeYears,
  NO_ANSWERS,
  QUESTIONS,
  questionsFor,
  rowToAnswers,
  type BuyerAnswers,
  type Question,
} from "./buyer";

const ANSWERS: BuyerAnswers = {
  people: 2,
  lastOwned: "over_10_years",
  isExempt: false,
  income: 55_000,
  isPrivateEmployee: true,
  isSocialTenant: false,
};

describe("the answers", () => {
  it("are the same once saved and in the form", () => {
    const row = answersToRow(ANSWERS, "u1");
    expect(row).toEqual({
      user_id: "u1",
      people: 2,
      last_owned: "over_10_years",
      is_exempt: false,
      income: 55_000,
      is_private_employee: true,
      is_social_tenant: false,
    });
    expect(rowToAnswers(row)).toEqual(ANSWERS);
    expect(formToAnswers(answersToForm(ANSWERS))).toEqual(ANSWERS);
  });

  it("are told in a few words", () => {
    const label = (over: Partial<BuyerAnswers>) =>
      answersLabel({ ...ANSWERS, ...over }).replace(/\s/g, " ");
    expect(label({})).toBe("2 personnes, 55 000 € par an, primo-accédants");
    expect(label({ people: 8, lastOwned: "still" })).toBe(
      "8 personnes ou plus, 55 000 € par an, encore propriétaires"
    );
  });

  it("must be given, with a word on what is wrong", () => {
    const problem = (question: Question) => answerError(question, NO_ANSWERS);
    expect(problem("personnes")).toBe("Choisissez une réponse.");
    expect(problem("entreprise")).toBe("Choisissez une réponse.");
    expect(problem("revenus")).toBe("Indiquez vos revenus.");
    expect(QUESTIONS.map((question) => answerError(question, answersToForm(ANSWERS)))).toEqual(
      QUESTIONS.map((question) => (question === "exceptions" ? "Choisissez une réponse." : null))
    );
  });

  it("ask for the exceptions only to recent owners", () => {
    const form = { ...answersToForm(ANSWERS), isExempt: "yes" };
    expect(questionsFor(form)).not.toContain("exceptions");
    expect(formToAnswers(form)).toMatchObject({ isExempt: false });
    for (const lastOwned of ["recently", "still"]) {
      expect(questionsFor({ ...form, lastOwned })[2]).toBe("exceptions");
      expect(formToAnswers({ ...form, lastOwned })).toMatchObject({ lastOwned, isExempt: true });
    }
  });

  it("read the income as it is written", () => {
    const form = (income: string) => ({ ...answersToForm(ANSWERS), income });
    const read = (income: string) => formToAnswers(form(income)).income;
    expect(["55 000 €", "55\u202f000,40", "0"].map(read)).toEqual([55_000, 55_000, 0]);
    for (const text of ["-1", "beaucoup", "99999999"]) {
      expect(answerError("revenus", form(text))).toBe(
        "Les revenus doivent être un nombre d'euros, par exemple 55\u00a0000."
      );
    }
  });
});

describe("incomeYears", () => {
  it("is about two years before the loan, asked for in the coming months", () => {
    expect(incomeYears(new Date("2026-06-15"))).toEqual({ loan: 2026, notice: 2025, income: 2024 });
    expect(incomeYears(new Date("2026-12-26"))).toEqual({ loan: 2027, notice: 2026, income: 2025 });
    expect(incomeYears(new Date("2027-03-01"))).toEqual({ loan: 2027, notice: 2026, income: 2025 });
  });
});
