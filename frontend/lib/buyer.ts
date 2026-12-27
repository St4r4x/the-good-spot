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

// Said from the day they sold or left it: the year of the purchase does not matter.
export const LAST_OWNED_LABELS: Record<LastOwned, string> = {
  still: "Nous le sommes encore",
  recently: "Vendu ou quitté depuis moins de 2\u00a0ans",
  over_2_years: "Vendu ou quitté depuis 2 à 10\u00a0ans",
  over_10_years: "Jamais, ou il y a plus de 10\u00a0ans",
};

export const peopleOptionLabel = (people: number) => (people === 8 ? "8 ou +" : String(people));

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
    // Never asked to the others.
    isExempt: isRecentOwner(answers.lastOwned) ? yesOrNo(answers.isExempt) : "",
    income: answers.income.toLocaleString("fr-FR"),
    isPrivateEmployee: yesOrNo(answers.isPrivateEmployee),
    isSocialTenant: yesOrNo(answers.isSocialTenant),
  };
}

// In the order they are asked, as written in the address of the page.
export const QUESTIONS = [
  "personnes",
  "proprietaires",
  "exceptions",
  "revenus",
  "entreprise",
  "logement-social",
] as const;
export type Question = (typeof QUESTIONS)[number];

export const QUESTION_FIELDS: Record<Question, keyof BuyerAnswers> = {
  personnes: "people",
  proprietaires: "lastOwned",
  exceptions: "isExempt",
  revenus: "income",
  entreprise: "isPrivateEmployee",
  "logement-social": "isSocialTenant",
};

export const questionsFor = ({ lastOwned }: Pick<BuyerForm, "lastOwned">): Question[] =>
  QUESTIONS.filter((question) => question !== "exceptions" || isRecentOwner(lastOwned));

// Same limit as the constraint of migration 0009.
const MAX_INCOME = 10_000_000;

const readIncome = (text: string) => Math.round(Number(text.replace(/[\s€]/g, "").replace(",", ".")));

// What is wrong with an answer, if anything.
export function answerError(question: Question, form: BuyerForm): string | null {
  const isGiven = form[QUESTION_FIELDS[question]].trim() !== "";
  if (question !== "revenus") return isGiven ? null : "Choisissez une réponse.";
  if (!isGiven) return "Indiquez vos revenus.";
  const income = readIncome(form.income);
  return income >= 0 && income <= MAX_INCOME
    ? null
    : "Les revenus doivent être un nombre d'euros, par exemple 55\u00a0000.";
}

// Once there is nothing wrong with any of them.
export function formToAnswers(form: BuyerForm): BuyerAnswers {
  return {
    people: Number(form.people),
    lastOwned: form.lastOwned as LastOwned,
    isExempt: isRecentOwner(form.lastOwned) && form.isExempt === "yes",
    income: readIncome(form.income),
    isPrivateEmployee: form.isPrivateEmployee === "yes",
    isSocialTenant: form.isSocialTenant === "yes",
  };
}

// From looking at a housing to asking for a loan.
const MONTHS_TO_LOAN = 3;

// The income of which year counts, and the year of the tax notice it is on.
export function incomeYears(now = new Date()): { loan: number; notice: number; income: number } {
  const loan = new Date(now.getFullYear(), now.getMonth() + MONTHS_TO_LOAN, 1).getFullYear();
  return { loan, notice: loan - 1, income: loan - 2 };
}
