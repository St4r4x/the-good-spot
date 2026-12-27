"use client";

import { PageTitle } from "@/components/sub-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UpLink } from "@/components/view-link";
import {
  answerError,
  answersToForm,
  formToAnswers,
  incomeYears,
  isRecentOwner,
  LAST_OWNED_LABELS,
  peopleOptionLabel,
  QUESTION_FIELDS,
  questionsFor,
  type BuyerAnswers,
  type Question,
  type SavedAnswers,
} from "@/lib/buyer";
import { keepDraft, readDraft } from "@/lib/buyer-memory";
import { cn } from "@/lib/utils";
import { go, goBackTo, parentOf, type AidsStep, type View } from "@/lib/view";
import { KeyRound, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export type Buyer = {
  userId: string;
  answers: SavedAnswers;
  // Resolves to false when they are not in the database. Null erases them.
  onSave: (answers: BuyerAnswers | null) => Promise<boolean>;
};

// The screen of the aids, for a housing or in the project.
export type AidsView = Extract<View, { step?: AidsStep }>;

type Asked = {
  title: string;
  help?: string;
  cases?: string[];
  // None for the income, which is typed.
  options?: { value: string; label: string }[];
  // Short enough to be side by side.
  isGrid?: boolean;
};

const YES_NO = [
  { value: "yes", label: "Oui" },
  { value: "no", label: "Non" },
];

const ASKED: Record<Question, Asked> = {
  personnes: {
    title: "Combien serez-vous dans le logement ?",
    help: "Adultes et enfants. Vos réponses serviront pour tous vos logements.",
    options: Array.from({ length: 8 }, (_, i) => ({
      value: String(i + 1),
      label: peopleOptionLabel(i + 1),
    })),
    isGrid: true,
  },
  proprietaires: {
    title: "Avez-vous été propriétaires de votre résidence principale ?",
    help: "Le logement où vous habitez ou habitiez, pas celui que vous louez à d'autres. Répondez pour ceux qui emprunteront : si vos réponses diffèrent, choisissez la plus récente.",
    options: Object.entries(LAST_OWNED_LABELS).map(([value, label]) => ({ value, label })),
  },
  exceptions: {
    title: "Êtes-vous dans l'un de ces cas ?",
    cases: [
      "Vous n'avez que l'usufruit ou la nue-propriété de votre résidence principale.",
      "Un futur occupant a une carte mobilité avec la mention invalidité, une invalidité de 2e ou 3e catégorie, l'AAH ou l'AEEH.",
      "Une catastrophe a rendu votre logement inhabitable depuis moins de 2 ans.",
    ],
    options: YES_NO,
  },
  revenus: {
    title: "Quels sont vos revenus ?",
    help: "Additionnez les « revenus fiscaux de référence » de toutes les personnes qui vivront dans le logement.",
  },
  entreprise: {
    title: "L'un de vous est-il salarié d'une entreprise privée ?",
    help: "D'au moins 10 salariés, hors secteur agricole. C'est la condition du prêt Action Logement.",
    options: YES_NO,
  },
  "logement-social": {
    title: "Louez-vous un logement social ?",
    help: "Votre bailleur peut alors accepter de vous le vendre.",
    options: YES_NO,
  },
};

type FieldProps = { question: Question; value: string; onChange: (value: string) => void };

function Options({ question, value, onChange, labelledBy, describedBy }: FieldProps & {
  labelledBy: string;
  describedBy?: string;
}) {
  const { options, isGrid } = ASKED[question];
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={cn("grid gap-2.5", isGrid && "grid-cols-4")}
    >
      {options!.map((option) => (
        <label
          key={option.value}
          // Positioned, so that focusing a hidden button does not scroll the page.
          className={cn(
            "relative flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-border px-4 font-semibold transition-colors duration-150 motion-reduce:transition-none",
            "hover:bg-muted has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
            isGrid && "justify-center px-1 text-center"
          )}
        >
          <input
            type="radio"
            name={question}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className={isGrid ? "sr-only" : "size-5 shrink-0 cursor-pointer accent-foreground outline-none"}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

type IncomeProps = Omit<FieldProps, "question"> & { isWrong: boolean };

function Income({ value, onChange, isWrong }: IncomeProps) {
  const id = useId();
  const years = incomeYears();
  return (
    <div className="flex flex-col">
      <Label htmlFor={id} className="pb-2 text-[15px] leading-normal font-semibold">
        Revenus de {years.income}, en euros par an
      </Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode="numeric"
        enterKeyHint="next"
        autoComplete="off"
        aria-invalid={isWrong}
        aria-describedby={`${id}-help`}
        className="h-12 text-base"
      />
      <p id={`${id}-help`} className="pt-2.5 text-sm text-muted-foreground">
        C&apos;est écrit sur la première page de vos avis d&apos;impôt {years.notice}, pour un prêt
        demandé en {years.loan}.
      </p>
    </div>
  );
}

type BuyerQuestionsProps = {
  // Where the questions come from, and what they give way to.
  base: AidsView;
  step?: AidsStep;
  // Where the answers can be changed one by one.
  answersView: AidsView;
  answersLabel: string;
  // What the last button does.
  lastLabel: string;
  buyer: Buyer;
};

// One question at a time: all of them the first time, then only the one to change.
export function BuyerQuestions({
  base,
  step,
  answersView,
  answersLabel,
  lastLabel,
  buyer: { userId, answers, onSave },
}: BuyerQuestionsProps) {
  const id = useId();
  const topRef = useRef<HTMLFormElement>(null);
  const [isFirstTime] = useState(typeof answers !== "object");
  const [form, setForm] = useState(() =>
    typeof answers === "object" ? answersToForm(answers) : readDraft(userId)
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const questions = questionsFor(form);
  const known = questions.find((name) => name === step);
  const index = known ? questions.indexOf(known) : 0;
  // The ones before may be missing, when the page is opened there.
  const isReady = !isFirstTime || questions.slice(0, index).every((name) => !answerError(name, form));
  const question = known && isReady ? known : questions[0];
  const position = questions.indexOf(question);
  const next = isFirstTime
    ? questions[position + 1]
    : question === "proprietaires" && isRecentOwner(form.lastOwned)
      ? "exceptions"
      : undefined;

  const [shown, setShown] = useState(question);
  if (shown !== question) {
    setShown(question);
    setError(null);
  }
  useEffect(() => {
    topRef.current?.scrollIntoView?.({ block: "start" });
  }, [question]);

  // The first one takes the place of what they all lead to.
  const viewOf = (name: Question): AidsView =>
    isFirstTime && name === questions[0] ? base : { ...base, step: name };

  function handleChange(value: string) {
    const changed = { ...form, [QUESTION_FIELDS[question]]: value };
    setForm(changed);
    setError(null);
    if (isFirstTime) keepDraft(userId, changed);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = answerError(question, form);
    setError(problem);
    if (problem) return;
    if (next) {
      go(viewOf(next));
      return;
    }
    setIsSaving(true);
    if (await onSave(formToAnswers(form))) {
      keepDraft(userId, null);
      goBackTo(isFirstTime ? base : answersView);
    } else {
      setIsSaving(false);
      setError("Vos réponses n'ont pas pu être enregistrées. Réessayez.");
    }
  }

  const { title, help, cases, options } = ASKED[question];
  const hasHelp = help !== undefined || cases !== undefined;
  const field = { question, value: form[QUESTION_FIELDS[question]], onChange: handleChange };

  return (
    <form ref={topRef} onSubmit={handleSubmit} noValidate className="flex min-h-full flex-col px-5">
      {isFirstTime ? (
        <>
          <div className="flex min-h-12 items-center justify-between">
            <p className="text-[15px] font-semibold">Nos aides à l&apos;achat</p>
            <button
              type="button"
              onClick={() => goBackTo(parentOf(base)!)}
              aria-label="Fermer, vos réponses sont gardées"
              className="-mr-3 flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <p className="shrink-0 text-sm text-muted-foreground tabular-nums">
              Question {position + 1} sur {questions.length}
            </p>
            <div aria-hidden className="flex flex-1 gap-1.5">
              {questions.map((name, i) => (
                <span
                  key={name}
                  className={cn("h-1 flex-1 rounded-full", i <= position ? "bg-foreground" : "bg-border")}
                />
              ))}
            </div>
          </div>
        </>
      ) : (
        <UpLink to={answersView} className="-ml-1.5 min-h-12 self-start">
          {answersLabel}
        </UpLink>
      )}
      <div key={question} className={cn("flex flex-col pb-6", isFirstTime && "pt-6")}>
        <PageTitle id={`${id}-title`} className="text-[28px] leading-tight md:text-2xl">
          {title}
        </PageTitle>
        <div id={`${id}-help`} className="flex flex-col gap-2 pt-2 pb-6 text-[15px] text-muted-foreground">
          {help && <p>{help}</p>}
          {cases && (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {cases.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
        </div>
        {options ? (
          <Options
            {...field}
            labelledBy={`${id}-title`}
            describedBy={hasHelp ? `${id}-help` : undefined}
          />
        ) : (
          <Income {...field} isWrong={error !== null} />
        )}
        {error && (
          <p role="alert" className="pt-4 text-sm font-semibold text-destructive">
            {error}
          </p>
        )}
        {question === "revenus" && (
          <p className="mt-6 flex items-start gap-2.5 rounded-xl bg-muted px-4 py-3.5 text-sm">
            <KeyRound aria-hidden className="mt-px size-4.5 shrink-0 text-muted-foreground" />
            Gardé dans votre compte, pour calculer vos aides. Modifiable ou effaçable dans Notre
            projet.
          </p>
        )}
      </div>
      <div className="sticky bottom-0 mt-auto flex gap-3 bg-card pt-3 pb-4">
        {isFirstTime && position > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => goBackTo(viewOf(questions[position - 1]))}
            className="h-12 px-5"
          >
            Retour
          </Button>
        )}
        <Button type="submit" className="h-12 flex-1" disabled={isSaving}>
          {isSaving ? "Enregistrement…" : next ? "Continuer" : isFirstTime ? lastLabel : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
