// What decides which aids to buy a home someone can have.
export type LastOwned = "still" | "recently" | "over_2_years" | "over_10_years";

export type BuyerAnswers = {
  // In the housing. 8 also stands for more.
  people: number;
  // When they last owned the home they lived in, whenever they bought it. The last one is also
  // for never.
  lastOwned: LastOwned;
  // A few cases for which owning a home recently does not matter.
  isExempt: boolean;
  // Their "revenus fiscaux de référence", added up.
  income: number;
  isPrivateEmployee: boolean;
  isSocialTenant: boolean;
};

// In the last two years: most aids are for the others.
export const isRecentOwner = (lastOwned: string) => lastOwned === "still" || lastOwned === "recently";

// "none" when the questions were not answered yet.
export type SavedAnswers = BuyerAnswers | "none" | "error";

export type BuyerAnswersRow = {
  user_id: string;
  people: number;
  last_owned: LastOwned;
  is_exempt: boolean;
  income: number;
  is_private_employee: boolean;
  is_social_tenant: boolean;
};

export function rowToAnswers(row: BuyerAnswersRow): BuyerAnswers {
  return {
    people: row.people,
    lastOwned: row.last_owned,
    isExempt: row.is_exempt,
    income: row.income,
    isPrivateEmployee: row.is_private_employee,
    isSocialTenant: row.is_social_tenant,
  };
}

export function answersToRow(answers: BuyerAnswers, userId: string): BuyerAnswersRow {
  return {
    user_id: userId,
    people: answers.people,
    last_owned: answers.lastOwned,
    is_exempt: answers.isExempt,
    income: answers.income,
    is_private_employee: answers.isPrivateEmployee,
    is_social_tenant: answers.isSocialTenant,
  };
}

export const peopleLabel = ({ people }: BuyerAnswers) =>
  people === 8 ? "8\u00a0personnes ou plus" : `${people}\u00a0personne${people > 1 ? "s" : ""}`;

// "2 personnes, 55 000 € par an, primo-accédants".
export function answersLabel(answers: BuyerAnswers): string {
  const income = `${answers.income.toLocaleString("fr-FR")}\u00a0€ par an`;
  const owned = {
    still: "encore propriétaires",
    recently: "propriétaires il y a moins de 2 ans",
    over_2_years: "primo-accédants",
    over_10_years: "primo-accédants",
  };
  return [peopleLabel(answers), income, owned[answers.lastOwned]].join(", ");
}

// What the form fields hold: "yes" or "no" for the questions that ask for it.
export type BuyerForm = Record<keyof BuyerAnswers, string>;

export const NO_ANSWERS: BuyerForm = {
  people: "",
  lastOwned: "",
  isExempt: "",
  income: "",
  isPrivateEmployee: "",
  isSocialTenant: "",
};

const yesOrNo = (value: boolean) => (value ? "yes" : "no");

export function answersToForm(answers: BuyerAnswers): BuyerForm {
  return {
    people: String(answers.people),
    lastOwned: answers.lastOwned,
    isExempt: yesOrNo(answers.isExempt),
    income: String(answers.income),
    isPrivateEmployee: yesOrNo(answers.isPrivateEmployee),
    isSocialTenant: yesOrNo(answers.isSocialTenant),
  };
}

// Same limit as the constraint of migration 0009.
const MAX_INCOME = 10_000_000;

export function parseBuyerForm(form: BuyerForm): { answers: BuyerAnswers } | { error: string } {
  const isRecent = isRecentOwner(form.lastOwned);
  const missing = Object.entries(form).some(
    ([name, value]) => !value.trim() && (name !== "isExempt" || isRecent)
  );
  if (missing) return { error: "Répondez à toutes les questions." };
  const income = Math.round(Number(form.income.replace(/[\s€]/g, "").replace(",", ".")));
  if (!(income >= 0 && income <= MAX_INCOME)) {
    return { error: "Les revenus doivent être un nombre d'euros, par exemple 55000." };
  }
  return {
    answers: {
      people: Number(form.people),
      lastOwned: form.lastOwned as LastOwned,
      isExempt: isRecent && form.isExempt === "yes",
      income,
      isPrivateEmployee: form.isPrivateEmployee === "yes",
      isSocialTenant: form.isSocialTenant === "yes",
    },
  };
}

// From looking at a housing to asking for a loan.
const MONTHS_TO_LOAN = 3;

// The income of which year counts, and the year of the tax notice it is on.
export function incomeYears(now = new Date()): { loan: number; notice: number; income: number } {
  const loan = new Date(now.getFullYear(), now.getMonth() + MONTHS_TO_LOAN, 1).getFullYear();
  return { loan, notice: loan - 1, income: loan - 2 };
}
