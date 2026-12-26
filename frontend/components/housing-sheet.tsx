"use client";

import { hasListingDraft, hasPriceDraft, PriceForm, type EditableHousing } from "@/components/housing-fields";
import { Recompute, type OnRecompute } from "@/components/recompute";
import { PageTitle } from "@/components/sub-page";
import { TripSummary, Verdict } from "@/components/trip-diagram";
import { CloseLink, LINK_CLASS, UpLink, ViewLink } from "@/components/view-link";
import { splitAddress } from "@/lib/address";
import type { SavedAnswers } from "@/lib/buyer";
import type { PoiGroup } from "@/lib/api";
import {
  aidsFact,
  aroundFact,
  listingFact,
  placesFact,
  priceFact,
  schoolsFact,
  tripsFact,
  type Fact,
} from "@/lib/home-facts";
import {
  homeSummary,
  HOUSING_STATUS_LABELS,
  priceText,
  type HousingStatus,
} from "@/lib/housing-details";
import type { MyPlace } from "@/lib/my-places";
import type { Person } from "@/lib/people";
import type { NearestPlace } from "@/lib/pois";
import { schoolsOf } from "@/lib/schools";
import { useAnswer, type Answer } from "@/lib/use-answer";
import { useFocus } from "@/lib/use-focus";
import { useAids, usePrices } from "@/lib/use-home";
import { cn } from "@/lib/utils";
import type { Topic } from "@/lib/view";
import {
  ChevronRight,
  Euro,
  ExternalLink,
  GraduationCap,
  HandCoins,
  MapPin,
  NotebookPen,
  Route,
  Star,
  Trees,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

const TOPICS: { topic: Topic; Icon: LucideIcon; title: string }[] = [
  { topic: "trajets", Icon: Route, title: "Trajets" },
  { topic: "prix", Icon: Euro, title: "Prix" },
  { topic: "aides", Icon: HandCoins, title: "Aides" },
  { topic: "ecoles", Icon: GraduationCap, title: "Écoles" },
  { topic: "autour", Icon: Trees, title: "Autour" },
  { topic: "lieux", Icon: Star, title: "Nos lieux" },
  { topic: "annonce", Icon: NotebookPen, title: "Annonce et notes" },
];

function StatusSelect({ housing, onSaveDetails }: EditableHousing) {
  // Until it is saved.
  const [chosen, setChosen] = useState<HousingStatus | "" | null>(null);
  const [isUnsaved, setIsUnsaved] = useState(false);

  async function handleChange(value: HousingStatus | "") {
    setChosen(value);
    setIsUnsaved(!(await onSaveDetails({ status: value || null })));
    setChosen(null);
  }

  return (
    <>
      <select
        aria-label="Statut"
        value={chosen ?? housing.details.status ?? ""}
        onChange={(e) => handleChange(e.target.value as HousingStatus | "")}
        className="-ml-1 field-sizing-content h-11 max-w-full cursor-pointer rounded-lg bg-card text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <option value="">Sans statut</option>
        {Object.entries(HOUSING_STATUS_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {isUnsaved && (
        <p role="alert" className="w-full text-sm text-destructive">
          Ce statut n&apos;a pas pu être enregistré. Réessayez.
        </p>
      )}
    </>
  );
}

type TopicLineProps = {
  homeId: string;
  topic: (typeof TOPICS)[number];
  fact: Fact;
  isUnsaved: boolean;
  takesFocus: boolean;
};

function TopicLine({ homeId, topic: { topic, Icon, title }, fact, isUnsaved, takesFocus }: TopicLineProps) {
  const ref = useFocus<HTMLAnchorElement>(takesFocus);
  const more = isUnsaved ? "Saisie non enregistrée" : fact.more;
  return (
    <li className="border-t border-border">
      <ViewLink
        ref={ref}
        to={{ space: "homes", home: homeId, topic }}
        className="flex min-h-15 items-center gap-3.5 py-2 pr-3.5 pl-5 transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset motion-reduce:transition-none"
      >
        <Icon aria-hidden className="size-5.5 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[13px] leading-snug text-muted-foreground">{fact.title ?? title}</span>
          <span
            className={cn(
              "line-clamp-2 text-[15px] leading-snug font-semibold",
              fact.isToDo && "text-primary"
            )}
          >
            {fact.value}
          </span>
          {more && <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{more}</span>}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      </ViewLink>
    </li>
  );
}

// Null when there is nothing to say there.
function factOf<T>(answer: Answer<T>, describe: (found: T) => Fact): Fact | null {
  if (answer === null) return null;
  if (answer === "loading") return { value: "Recherche…" };
  if (answer === "error") return { value: "Pas chargé : réessayez plus tard" };
  return describe(answer);
}

const ASK_FOR_AIDS: Fact = {
  value: "Trouver nos aides",
  more: "Prêt à taux zéro, prêt Action Logement…",
  isToDo: true,
};

export type HousingSheetProps = EditableHousing & {
  people: [Person, Person];
  limits: [number, number];
  hasZone: boolean;
  nearest: NearestPlace[];
  poiGroups: PoiGroup[];
  // Null when they could not be loaded.
  myPlaces: MyPlace[] | null;
  answers: SavedAnswers;
  onRecompute: OnRecompute;
};

type Props = HousingSheetProps & {
  // The one that was open until now.
  closedTopic?: Topic;
};

// All that is known about a housing, on one screen. Each line opens the rest.
export function HousingSheet({ closedTopic, ...sheet }: Props) {
  const { housing, draft, people, limits, hasZone, nearest, poiGroups, myPlaces, answers } = sheet;
  const { id, details, isNew, timesOutdated } = housing;
  const area = usePrices(housing, isNew ? "new" : "old");
  const aids = useAids(housing, typeof answers === "object" ? answers : null);
  const schools = useAnswer(schoolsOf, housing);
  const [isPriceGiven, setIsPriceGiven] = useState(false);

  const { street, town } = splitAddress(housing.resolvedAddress);
  const price = priceText(details);
  const size = homeSummary(details, isNew);
  const isPriceUnknown = details.price === null && details.surface === null;
  const isCompared = details.price !== null && details.surface !== null;
  const facts: Record<Topic, Fact | null> = {
    trajets: tripsFact(housing, people),
    prix:
      area === "loading" && isCompared
        ? { value: "Recherche…" }
        : priceFact(housing, typeof area === "string" ? null : area),
    aides:
      answers === "error"
        ? { value: "Vos réponses n'ont pas pu être chargées" }
        : factOf(aids, (found) => (answers === "none" ? ASK_FOR_AIDS : aidsFact(found))),
    ecoles: factOf(schools, schoolsFact),
    autour: aroundFact(nearest, poiGroups),
    lieux: placesFact(myPlaces, housing),
    annonce: listingFact(details),
  };
  const isUnsaved = (topic: Topic) =>
    (topic === "prix" && !isPriceUnknown && hasPriceDraft(draft)) ||
    (topic === "annonce" && hasListingDraft(draft));

  return (
    <>
      <div className="flex min-h-12 items-center justify-between gap-5 pr-5 pl-3.5">
        <UpLink
          to={{ space: "homes" }}
          aria-label="Retour aux logements"
          className="mr-auto xl:hidden"
        >
          Logements
        </UpLink>
        {details.listingUrl && (
          <a
            href={details.listingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(LINK_CLASS, "xl:pl-1.5")}
          >
            <ExternalLink aria-hidden className="size-4" />
            Annonce
          </a>
        )}
        <ViewLink to={{ space: "map", home: id }} className={cn(LINK_CLASS, "md:hidden")}>
          <MapPin aria-hidden className="size-4.5" />
          Carte
        </ViewLink>
        {/* Beside the list, there is nothing to go back to. */}
        <CloseLink
          to={{ space: "homes" }}
          aria-label="Fermer la fiche"
          className="-mr-3 ml-auto hidden xl:flex"
        />
      </div>
      <div className="flex flex-col px-5 pb-4">
        <PageTitle takesFocus={!closedTopic}>{street}</PageTitle>
        {town && <p className="text-[15px] text-muted-foreground">{town}</p>}
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          {(price || size) && (
            <span className="text-[15px]">
              {price && <b className="text-lg">{price}</b>}
              {price && size && " · "}
              {size}
            </span>
          )}
          <StatusSelect {...sheet} />
        </div>
        {timesOutdated ? (
          <div className="flex flex-col items-start text-sm text-muted-foreground">
            {hasZone && <Verdict housing={housing} limits={limits} people={people} />}
            Trajets calculés avec vos anciens réglages.
            {hasZone && (
              <Recompute text="Recalculer" housing={housing} onRecompute={sheet.onRecompute} />
            )}
          </div>
        ) : (
          <TripSummary housing={housing} limits={limits} people={people} />
        )}
      </div>
      {isPriceUnknown && (
        <section aria-labelledby={`${id}-price`} className="border-t border-border px-5 py-4">
          <h3 id={`${id}-price`} className="pb-3 font-bold">
            Que dit l&apos;annonce ?
          </h3>
          <PriceForm {...sheet} isAsking onSaved={() => setIsPriceGiven(true)} />
        </section>
      )}
      <ul className="border-b border-border md:border-b-0">
        {TOPICS.map((topic) => {
          const fact = facts[topic.topic];
          return (
            fact && (
              <TopicLine
                key={topic.topic}
                homeId={id}
                topic={topic}
                fact={fact}
                isUnsaved={isUnsaved(topic.topic)}
                takesFocus={topic.topic === closedTopic || (topic.topic === "prix" && isPriceGiven)}
              />
            )
          );
        })}
      </ul>
    </>
  );
}
