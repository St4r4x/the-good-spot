// What decides which aids to buy a home someone can have.
export type LastOwned = "still" | "recently" | "over_2_years" | "over_10_years";

export type BuyerAnswers = {
  // In the housing. 8 also stands for more.
  people: number;
  // Only the conditions of those who borrow count: another one can just bring savings. Null when
  // it was not asked yet.
  isSingleBorrower: boolean | null;
  // When those who borrow last owned the home they lived in, whenever they bought it. The last
  // one is also for never.
  lastOwned: LastOwned;
  // A few cases for which owning a home recently does not matter.
  isExempt: boolean;
  // Their "revenus fiscaux de référence", added up.
  income: number;
  // What they pay without a loan, on top of the fees. Null when it was not asked yet.
  savings: number | null;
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
  is_single_borrower?: boolean | null;
  last_owned: LastOwned;
  is_exempt: boolean;
  income: number;
  savings?: number | null;
  is_private_employee: boolean;
  is_social_tenant: boolean;
};

export function rowToAnswers(row: BuyerAnswersRow): BuyerAnswers {
  return {
    people: row.people,
    isSingleBorrower: row.is_single_borrower ?? null,
    lastOwned: row.last_owned,
    isExempt: row.is_exempt,
    income: row.income,
    savings: row.savings ?? null,
    isPrivateEmployee: row.is_private_employee,
    isSocialTenant: row.is_social_tenant,
  };
}

export function answersToRow(answers: BuyerAnswers, userId: string): BuyerAnswersRow {
  return {
    user_id: userId,
    people: answers.people,
    is_single_borrower: answers.isSingleBorrower,
    last_owned: answers.lastOwned,
    is_exempt: answers.isExempt,
    income: answers.income,
    savings: answers.savings,
    is_private_employee: answers.isPrivateEmployee,
    is_social_tenant: answers.isSocialTenant,
  };
}

// Said from the day they sold or left it: the year of the purchase does not matter.
export const lastOwnedLabels = (isSingleBorrower: boolean | null): Record<LastOwned, string> => ({
  still: isSingleBorrower ? "Elle l'est encore" : "Nous le sommes encore",
  recently: "Vendu ou quitté depuis moins de 2\u00a0ans",
  over_2_years: "Vendu ou quitté depuis 2 à 10\u00a0ans",
  over_10_years: "Jamais, ou il y a plus de 10\u00a0ans",
});

export const borrowersLabel = (isSingleBorrower: boolean) =>
  isSingleBorrower ? "Une seule personne" : "Nous, ensemble";

export const peopleOptionLabel = (people: number) => (people === 8 ? "8 ou +" : String(people));

export const peopleLabel = ({ people }: BuyerAnswers) =>
  people === 8 ? "8\u00a0personnes ou plus" : `${people}\u00a0personne${people > 1 ? "s" : ""}`;

// "2 personnes, 55 000 € par an, primo-accédants".
export function answersLabel(answers: BuyerAnswers): string {
  const { isSingleBorrower, lastOwned } = answers;
  const income = `${answers.income.toLocaleString("fr-FR")}\u00a0€ par an`;
  const owned = {
    still: ["encore propriétaires", "encore propriétaire"],
    recently: ["propriétaires il y a moins de 2 ans", "propriétaire il y a moins de 2 ans"],
    over_2_years: ["primo-accédants", "primo-accédante"],
    over_10_years: ["primo-accédants", "primo-accédante"],
  };
  const borrower = isSingleBorrower
    ? ["une seule emprunte", owned[lastOwned][1]]
    : [owned[lastOwned][0]];
  return [peopleLabel(answers), income, ...borrower].join(", ");
}

// What the form fields hold: "yes" or "no" for the questions that ask for it.
export type BuyerForm = Record<keyof BuyerAnswers, string>;

export const NO_ANSWERS: BuyerForm = {
  people: "",
  isSingleBorrower: "",
  lastOwned: "",
  isExempt: "",
  income: "",
  savings: "",
  isPrivateEmployee: "",
  isSocialTenant: "",
};

const yesOrNo = (value: boolean) => (value ? "yes" : "no");
const unlessNull = <T>(value: T | null, write: (value: T) => string) =>
  value === null ? "" : write(value);
const amount = (value: number) => value.toLocaleString("fr-FR");

export function answersToForm(answers: BuyerAnswers): BuyerForm {
  return {
    people: String(answers.people),
    // The next two are never asked to the others.
    isSingleBorrower: answers.people === 1 ? "" : unlessNull(answers.isSingleBorrower, yesOrNo),
    lastOwned: answers.lastOwned,
    isExempt: isRecentOwner(answers.lastOwned) ? yesOrNo(answers.isExempt) : "",
    income: amount(answers.income),
    savings: unlessNull(answers.savings, amount),
    isPrivateEmployee: yesOrNo(answers.isPrivateEmployee),
    isSocialTenant: yesOrNo(answers.isSocialTenant),
  };
}

// In the order they are asked, as written in the address of the page.
export const QUESTIONS = [
  "personnes",
  "emprunteurs",
  "proprietaires",
  "exceptions",
  "revenus",
  "apport",
  "entreprise",
  "logement-social",
] as const;
export type Question = (typeof QUESTIONS)[number];

export const QUESTION_FIELDS: Record<Question, keyof BuyerAnswers> = {
  personnes: "people",
  emprunteurs: "isSingleBorrower",
  proprietaires: "lastOwned",
  exceptions: "isExempt",
  revenus: "income",
  apport: "savings",
  entreprise: "isPrivateEmployee",
  "logement-social": "isSocialTenant",
};

type Known = Pick<BuyerForm | BuyerAnswers, "people" | "lastOwned">;

export function questionsFor({ people, lastOwned }: Known): Question[] {
  const isAsked: Partial<Record<Question, boolean>> = {
    emprunteurs: String(people) !== "1",
    exceptions: isRecentOwner(lastOwned),
  };
  return QUESTIONS.filter((question) => isAsked[question] ?? true);
}

// Same limit as the constraints of migrations 0009 and 0010.
const MAX_AMOUNT = 10_000_000;

const readAmount = (text: string) => Math.round(Number(text.replace(/[\s€]/g, "").replace(",", ".")));

// What to say for those that are typed.
const AMOUNT_ERRORS: Partial<Record<Question, { missing: string; wrong: string }>> = {
  revenus: {
    missing: "Indiquez vos revenus.",
    wrong: "Les revenus doivent être un nombre d'euros, par exemple 55\u00a0000.",
  },
  apport: {
    missing: "Indiquez votre apport, ou 0.",
    wrong: "L'apport doit être un nombre d'euros, par exemple 40\u00a0000.",
  },
};

// What is wrong with an answer, if anything.
export function answerError(question: Question, form: BuyerForm): string | null {
  const answer = form[QUESTION_FIELDS[question]];
  const isGiven = answer.trim() !== "";
  const errors = AMOUNT_ERRORS[question];
  if (!errors) return isGiven ? null : "Choisissez une réponse.";
  if (!isGiven) return errors.missing;
  const read = readAmount(answer);
  return read >= 0 && read <= MAX_AMOUNT ? null : errors.wrong;
}

// The answers with another one. Those about who borrows are asked again when it is someone else.
export function changeAnswer(form: BuyerForm, question: Question, value: string): BuyerForm {
  const changed = { ...form, [QUESTION_FIELDS[question]]: value };
  // They were asked about all of them before.
  const isSameBorrower = question !== "emprunteurs" || value === (form.isSingleBorrower || "no");
  return isSameBorrower
    ? changed
    : { ...changed, lastOwned: "", isExempt: "", isPrivateEmployee: "" };
}

// Once there is nothing wrong with any of them, except for those that were never asked.
export function formToAnswers(form: BuyerForm): BuyerAnswers {
  return {
    people: Number(form.people),
    isSingleBorrower:
      form.people !== "1" && (form.isSingleBorrower === "" ? null : form.isSingleBorrower === "yes"),
    lastOwned: form.lastOwned as LastOwned,
    isExempt: isRecentOwner(form.lastOwned) && form.isExempt === "yes",
    income: readAmount(form.income),
    savings: form.savings === "" ? null : readAmount(form.savings),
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
