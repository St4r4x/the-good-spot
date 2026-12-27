"use client";

import { BuyerAids } from "@/components/buyer-aids";
import { LINK_CLASS, ViewLink } from "@/components/view-link";
import { peopleLabel, type BuyerAnswers } from "@/lib/buyer";
import type { HousingMarker } from "@/lib/housing";
import { useAids } from "@/lib/use-home";
import { cn } from "@/lib/utils";

function describe({ isNew, details: { price } }: HousingMarker, answers: BuyerAnswers): string {
  const flat = `Appartement ${isNew ? "neuf" : "ancien"}`;
  const cost = price === null ? "" : ` à ${price.toLocaleString("fr-FR")}\u00a0€`;
  const savings = answers.savings
    ? `, ${answers.savings.toLocaleString("fr-FR")}\u00a0€ d'apport`
    : "";
  return `${flat}${cost}, ${peopleLabel(answers)}${savings}`;
}

type AidsDetailsProps = { housing: HousingMarker; answers: BuyerAnswers };

// Which aids they can have to buy this housing.
export function AidsDetails({ housing, answers }: AidsDetailsProps) {
  const aids = useAids(housing, answers);
  return (
    <div className="flex flex-col pt-3 text-sm">
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted pl-3.5">
        <p>{describe(housing, answers)}</p>
        <ViewLink
          to={{ space: "homes", home: housing.id, topic: "aides", step: "reponses" }}
          aria-label="Modifier nos réponses"
          className={cn(LINK_CLASS, "shrink-0 px-3")}
        >
          Modifier
        </ViewLink>
      </div>
      {aids === "loading" && (
        <p role="status" className="pt-4">
          Calcul de vos aides…
        </p>
      )}
      {aids === "error" && (
        <p role="alert" className="pt-4">
          Les aides n&apos;ont pas pu être chargées.
        </p>
      )}
      {aids === null && (
        <p className="pt-4">Ces aides sont pour l&apos;achat d&apos;un logement en Île-de-France.</p>
      )}
      {aids && typeof aids === "object" && <BuyerAids aids={aids} />}
    </div>
  );
}
