import { ZoneLegend } from "@/components/map/map-legend";
import { ViewLink } from "@/components/view-link";
import { NO_ANSWERS, questionsFor } from "@/lib/buyer";
import type { Person } from "@/lib/people";
import type { View } from "@/lib/view";
import { ChevronRight, HandCoins, Search, X, type LucideIcon } from "lucide-react";

type NextStepProps = { to: View; Icon: LucideIcon; title: string; hint: string };

function NextStep({ to, Icon, title, hint }: NextStepProps) {
  return (
    <li className="border-t border-border last:-mb-2">
      <ViewLink
        to={to}
        className="flex min-h-15 items-center gap-3.5 rounded-sm py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon aria-hidden className="size-5.5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-snug font-semibold">{title}</span>
          <span className="block text-[13px] leading-snug text-muted-foreground">{hint}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      </ViewLink>
    </li>
  );
}

const QUESTIONS = questionsFor(NO_ANSWERS).length;

type ZoneReadyProps = {
  // They could have some, and were not asked yet.
  asksForAids: boolean;
  // Over the map of a phone. Elsewhere, the form to test an address is right below.
  overMap?: { people: [Person, Person]; limits: [number, number]; onClose: () => void };
};

// What there is to do with a zone, until a first housing is tested.
export function ZoneReady({ asksForAids, overMap }: ZoneReadyProps) {
  return (
    <div className="flex flex-col gap-3">
      <div role="status" className="flex flex-col gap-1.5">
        <h2 className="pr-10 font-heading text-xl leading-tight font-bold">Votre zone est prête</h2>
        {overMap ? (
          <p className="flex items-center gap-2.5 text-sm">
            <ZoneLegend people={overMap.people} limits={overMap.limits} />
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Testez une première annonce : son lien ou son adresse suffit.
          </p>
        )}
      </div>
      {overMap && (
        <button
          type="button"
          onClick={overMap.onClose}
          aria-label="Fermer"
          className="absolute top-1.5 right-1.5 flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X aria-hidden className="size-5" />
        </button>
      )}
      {(overMap || asksForAids) && (
        <ul>
          {overMap && (
            <NextStep
              to={{ space: "test" }}
              Icon={Search}
              title="Tester une première annonce"
              hint="Son lien ou son adresse suffit"
            />
          )}
          {asksForAids && (
            <NextStep
              to={{ space: "project", page: "aides" }}
              Icon={HandCoins}
              title="Trouver vos aides à l'achat"
              hint={`${QUESTIONS} questions, 3 minutes`}
            />
          )}
        </ul>
      )}
    </div>
  );
}
