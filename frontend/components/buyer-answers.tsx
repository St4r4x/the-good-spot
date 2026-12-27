"use client";

import type { AidsView, Buyer } from "@/components/buyer-questions";
import { LineLink } from "@/components/line-link";
import { Button } from "@/components/ui/button";
import {
  borrowersLabel,
  lastOwnedLabels,
  peopleLabel,
  questionsFor,
  type BuyerAnswers,
  type Question,
} from "@/lib/buyer";
import { goBackTo, parentOf } from "@/lib/view";
import { useState } from "react";

const yesOrNo = (value: boolean) => (value ? "Oui" : "Non");
const euros = (value: number) => `${value.toLocaleString("fr-FR")}\u00a0€`;

type Line = {
  title: string;
  // When only one of them borrows, and it is about that person.
  aloneTitle?: string;
  // Null when it was never asked.
  value: (answers: BuyerAnswers) => string | null;
};

const LINES: Record<Question, Line> = {
  personnes: { title: "Dans le logement", value: peopleLabel },
  emprunteurs: {
    title: "Qui empruntera\u00a0?",
    value: ({ isSingleBorrower }) =>
      isSingleBorrower === null ? null : borrowersLabel(isSingleBorrower),
  },
  proprietaires: {
    title: "Propriétaires de votre résidence principale",
    aloneTitle: "Propriétaire de sa résidence principale",
    value: ({ lastOwned, isSingleBorrower }) => lastOwnedLabels(isSingleBorrower)[lastOwned],
  },
  exceptions: {
    title: "Usufruit, invalidité ou catastrophe",
    value: ({ isExempt }) => yesOrNo(isExempt),
  },
  revenus: {
    title: "Revenus fiscaux de référence",
    value: ({ income }) => `${euros(income)} par an`,
  },
  apport: {
    title: "Votre apport",
    value: ({ savings }) => (savings === null ? null : euros(savings)),
  },
  entreprise: {
    title: "Salarié d'une entreprise privée de 10 personnes ou plus",
    aloneTitle: "Salariée d'une entreprise privée de 10 personnes ou plus",
    value: ({ isPrivateEmployee }) => yesOrNo(isPrivateEmployee),
  },
  "logement-social": {
    title: "Locataires d'un logement social",
    value: ({ isSocialTenant }) => yesOrNo(isSocialTenant),
  },
};

type BuyerAnswersListProps = { base: AidsView; answers: BuyerAnswers; onSave: Buyer["onSave"] };

// The answers, to change one by one.
export function BuyerAnswersList({ base, answers, onSave }: BuyerAnswersListProps) {
  const [isErasing, setIsErasing] = useState(false);
  const [isKept, setIsKept] = useState(false);

  async function handleErase() {
    setIsErasing(true);
    setIsKept(false);
    // Without answers, there is nothing left to show here.
    if (await onSave(null)) goBackTo(parentOf(base)!);
    else {
      setIsErasing(false);
      setIsKept(true);
    }
  }

  return (
    <>
      <ul className="-mx-5 mt-4 border-b border-border">
        {questionsFor(answers).map((question) => {
          const { title, aloneTitle, value } = LINES[question];
          const answer = value(answers);
          return (
            <LineLink
              key={question}
              to={{ ...base, step: question }}
              title={(answers.isSingleBorrower && aloneTitle) || title}
              value={answer ?? "À indiquer"}
              isToDo={answer === null}
            />
          );
        })}
      </ul>
      <Button
        variant="ghost"
        onClick={handleErase}
        disabled={isErasing}
        className="mt-3 -ml-4 self-start text-destructive hover:text-destructive"
      >
        Effacer nos réponses
      </Button>
      {isKept && (
        <p role="alert" className="text-sm text-destructive">
          Vos réponses n&apos;ont pas pu être effacées. Réessayez.
        </p>
      )}
    </>
  );
}
