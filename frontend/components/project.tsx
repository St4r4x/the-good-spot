import { MY_PLACES_HINT } from "@/components/my-places";
import { PageTitle } from "@/components/sub-page";
import { SearchSummary } from "@/components/search-summary";
import { LINK_CLASS, ViewLink } from "@/components/view-link";
import type { PoiGroup } from "@/lib/api";
import { answersLabel, type SavedAnswers } from "@/lib/buyer";
import type { Person } from "@/lib/people";
import { POI_GROUP_ICONS, POI_GROUP_LABELS } from "@/lib/pois";
import { supabase } from "@/lib/supabase/client";
import type { TravelSettings } from "@/lib/sync";
import type { ProjectPage } from "@/lib/view";
import { LogOut } from "lucide-react";
import type { ReactNode } from "react";

type SectionProps = {
  title: string;
  // Where it is changed, and what to call that.
  page?: ProjectPage;
  action?: string;
  children: ReactNode;
};

function Section({ title, page, action = "Modifier", children }: SectionProps) {
  return (
    <section className="border-t border-border px-5 pt-2 pb-4 md:first-of-type:border-t-0">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h3 className="font-bold">{title}</h3>
        {page && (
          <ViewLink to={{ space: "project", page }} className={LINK_CLASS}>
            {action}
            {action === "Modifier" && <span className="sr-only"> : {title}</span>}
          </ViewLink>
        )}
      </div>
      {children}
    </section>
  );
}

type ProjectProps = {
  email: string;
  people: [Person, Person];
  addresses: [string, string];
  settings: [TravelSettings, TravelSettings];
  answers: SavedAnswers;
  poiGroups: PoiGroup[];
  myPlaces: ReactNode;
};

// What is the same for all the housings.
export function Project({
  email,
  people,
  addresses,
  settings,
  answers,
  poiGroups,
  myPlaces,
}: ProjectProps) {
  return (
    <>
      <PageTitle className="px-5 pt-5 pb-3 md:sr-only">Notre projet</PageTitle>
      <Section title="Nos trajets" page="trajets">
        <SearchSummary people={people} addresses={addresses} settings={settings} />
      </Section>
      {answers === "error" ? (
        <Section title="Nos aides à l'achat">
          <p role="alert" className="text-sm text-destructive">
            Vos réponses n&apos;ont pas pu être chargées. Rechargez la page.
          </p>
        </Section>
      ) : (
        <Section
          title="Nos aides à l'achat"
          page="aides"
          action={answers === "none" ? "Trouver nos aides" : undefined}
        >
          <p className="text-sm text-muted-foreground">
            {answers === "none"
              ? "Prêt à taux zéro, prêt Action Logement… Quelques questions suffisent."
              : `${answersLabel(answers)}. Les montants sont sur la fiche de chaque logement.`}
          </p>
        </Section>
      )}
      <Section title="Nos lieux">
        <p className="pb-3 text-sm text-muted-foreground">{MY_PLACES_HINT}</p>
        {myPlaces}
      </Section>
      <Section title="Ce qui compte autour" page="autour">
        {poiGroups.length ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
            {poiGroups.map((group) => {
              const Icon = POI_GROUP_ICONS[group];
              return (
                <li key={group} className="flex items-center gap-1.5">
                  <Icon aria-hidden className="size-4 text-muted-foreground" />
                  {POI_GROUP_LABELS[group]}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Écoles, parcs, marchés… Choisissez ce qui s&apos;affiche sur la carte et autour de chaque
            logement.
          </p>
        )}
      </Section>
      <div className="border-y border-border md:border-b-0">
        <button
          type="button"
          onClick={() => supabase?.auth.signOut()}
          className="flex min-h-13 w-full cursor-pointer items-center gap-3 px-5 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          <LogOut aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block font-semibold">Se déconnecter</span>
            <span className="block truncate text-muted-foreground">{email}</span>
          </span>
        </button>
      </div>
    </>
  );
}
