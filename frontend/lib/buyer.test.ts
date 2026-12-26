import { describe, expect, it } from "vitest";
import {
  answersLabel,
  answersToForm,
  answersToRow,
  incomeYears,
  NO_ANSWERS,
  parseBuyerForm,
  rowToAnswers,
  type BuyerAnswers,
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
    expect(parseBuyerForm(answersToForm(ANSWERS))).toEqual({ answers: ANSWERS });
  });

  it("are told in a few words", () => {
    const label = (over: Partial<BuyerAnswers>) =>
      answersLabel({ ...ANSWERS, ...over }).replace(/\s/g, " ");
    expect(label({})).toBe("2 personnes, 55 000 € par an, primo-accédants");
    expect(label({ people: 8, lastOwned: "still" })).toBe(
      "8 personnes ou plus, 55 000 € par an, encore propriétaires"
    );
  });

  it("must all be given", () => {
    const form = answersToForm(ANSWERS);
    for (const name of ["people", "lastOwned", "income", "isPrivateEmployee", "isSocialTenant"] as const) {
      expect(parseBuyerForm({ ...form, [name]: "" })).toHaveProperty("error");
    }
    expect(parseBuyerForm(NO_ANSWERS)).toEqual({ error: "Répondez à toutes les questions." });
  });

  it("ask for the exception only to recent owners", () => {
    const form = { ...answersToForm(ANSWERS), isExempt: "yes" };
    expect(parseBuyerForm(form)).toMatchObject({ answers: { isExempt: false } });
    for (const lastOwned of ["recently", "still"]) {
      expect(parseBuyerForm({ ...form, lastOwned })).toMatchObject({ answers: { lastOwned, isExempt: true } });
    }
    expect(parseBuyerForm({ ...form, lastOwned: "recently", isExempt: "" })).toHaveProperty("error");
  });

  it("read the income as it is written", () => {
    const income = (text: string) => parseBuyerForm({ ...answersToForm(ANSWERS), income: text });
    expect(income("55 000 €")).toMatchObject({ answers: { income: 55_000 } });
    expect(income("55\u202f000,40")).toMatchObject({ answers: { income: 55_000 } });
    expect(income("0")).toMatchObject({ answers: { income: 0 } });
    for (const text of ["-1", "beaucoup", "99999999"]) {
      expect(income(text)).toEqual({ error: "Les revenus doivent être un nombre d'euros, par exemple 55000." });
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
