import { describe, expect, it } from "vitest";
import {
  answerError,
  answersLabel,
  answersToForm,
  answersToRow,
  changeAnswer,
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
  isSingleBorrower: true,
  lastOwned: "over_10_years",
  isExempt: false,
  income: 55_000,
  savings: 40_000,
  isPrivateEmployee: true,
  isSocialTenant: false,
};

describe("the answers", () => {
  it("are the same once saved and in the form", () => {
    const row = answersToRow(ANSWERS, "u1");
    expect(row).toEqual({
      user_id: "u1",
      people: 2,
      is_single_borrower: true,
      last_owned: "over_10_years",
      is_exempt: false,
      income: 55_000,
      savings: 40_000,
      is_private_employee: true,
      is_social_tenant: false,
    });
    expect(rowToAnswers(row)).toEqual(ANSWERS);
    expect(formToAnswers(answersToForm(ANSWERS))).toEqual(ANSWERS);
  });

  it("are told in a few words", () => {
    const label = (over: Partial<BuyerAnswers>) =>
      answersLabel({ ...ANSWERS, ...over }).replace(/\s/g, " ");
    const together = { isSingleBorrower: false };
    expect(label(together)).toBe("2 personnes, 55 000 € par an, primo-accédants");
    expect(label({})).toBe("2 personnes, 55 000 € par an, une seule emprunte, primo-accédante");
    expect(label({ ...together, people: 8, lastOwned: "still" })).toBe(
      "8 personnes ou plus, 55 000 € par an, encore propriétaires"
    );
  });

  it("must be given, with a word on what is wrong", () => {
    const problem = (question: Question) => answerError(question, NO_ANSWERS);
    expect(problem("personnes")).toBe("Choisissez une réponse.");
    expect(problem("entreprise")).toBe("Choisissez une réponse.");
    expect(problem("revenus")).toBe("Indiquez vos revenus.");
    expect(problem("apport")).toBe("Indiquez votre apport, ou 0.");
    expect(QUESTIONS.map((question) => answerError(question, answersToForm(ANSWERS)))).toEqual(
      QUESTIONS.map((question) => (question === "exceptions" ? "Choisissez une réponse." : null))
    );
  });

  it("ask for the exceptions only to recent owners", () => {
    const form = { ...answersToForm(ANSWERS), isExempt: "yes" };
    expect(questionsFor(form)).not.toContain("exceptions");
    expect(formToAnswers(form)).toMatchObject({ isExempt: false });
    for (const lastOwned of ["recently", "still"]) {
      expect(questionsFor({ ...form, lastOwned })[3]).toBe("exceptions");
      expect(formToAnswers({ ...form, lastOwned })).toMatchObject({ lastOwned, isExempt: true });
    }
  });

  it("ask who borrows, unless there is only one person", () => {
    const form = answersToForm(ANSWERS);
    expect(questionsFor(form)).toContain("emprunteurs");
    expect(questionsFor({ ...form, people: "1" })).not.toContain("emprunteurs");
    expect(formToAnswers({ ...form, people: "1" }).isSingleBorrower).toBe(false);
    // Nothing to keep if they are two again.
    expect(answersToForm({ ...ANSWERS, people: 1 }).isSingleBorrower).toBe("");
  });

  it("are asked again when someone else borrows", () => {
    const form = answersToForm(ANSWERS);
    const asked = { lastOwned: "", isExempt: "", isPrivateEmployee: "" };
    expect(changeAnswer(form, "emprunteurs", "no")).toEqual({ ...form, isSingleBorrower: "no", ...asked });
    expect(changeAnswer(form, "emprunteurs", "yes")).toEqual(form);
    expect(changeAnswer(form, "apport", "0")).toEqual({ ...form, savings: "0" });
    // Until then, they were about all of them.
    const before = { ...form, isSingleBorrower: "" };
    expect(changeAnswer(before, "emprunteurs", "no")).toEqual({ ...form, isSingleBorrower: "no" });
    expect(changeAnswer(before, "emprunteurs", "yes")).toEqual({ ...form, ...asked });
  });

  it("may be from before some of the questions", () => {
    const before = { ...answersToRow(ANSWERS, "u1"), is_single_borrower: undefined, savings: undefined };
    const answers = rowToAnswers(before);
    expect(answers).toEqual({ ...ANSWERS, isSingleBorrower: null, savings: null });
    // Changing another one does not answer them.
    expect(formToAnswers(answersToForm(answers))).toEqual(answers);
  });

  it("read the savings as the income", () => {
    const form = (savings: string) => ({ ...answersToForm(ANSWERS), savings });
    expect(["40 000 €", "0"].map((text) => formToAnswers(form(text)).savings)).toEqual([40_000, 0]);
    expect(answerError("apport", form("rien"))).toBe(
      "L'apport doit être un nombre d'euros, par exemple 40\u00a0000."
    );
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
