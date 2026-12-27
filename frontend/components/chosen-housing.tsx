import { TripLine, Verdict } from "@/components/trip-diagram";
import { buttonVariants } from "@/components/ui/button";
import { ViewLink } from "@/components/view-link";
import { isRented, type Goal } from "@/lib/goal";
import { splitHome, type HousingMarker } from "@/lib/housing";
import { homeSummary, priceText } from "@/lib/housing-details";
import type { Person } from "@/lib/people";
import { useId } from "react";

type ChosenHousingProps = {
  housing: HousingMarker;
  people: [Person, Person];
  limits: [number, number];
  goal: Goal | null;
  className?: string;
};

// The one touched on the map of a phone, where its sheet would hide the map.
export function ChosenHousing({ housing, people, limits, goal, className }: ChosenHousingProps) {
  const id = useId();
  const { street, town } = splitHome(housing);
  const summary = homeSummary(housing.details, housing.isNew, town);
  return (
    <section aria-labelledby={id} className={className}>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={id} className="font-bold">
            {street}
          </h2>
          <b className="shrink-0 empty:hidden">
            {priceText(housing.details, isRented(housing.details, goal))}
          </b>
        </div>
        {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
      </div>
      {housing.timesOutdated ? (
        <p className="text-sm text-muted-foreground">Trajets calculés avec vos anciens réglages.</p>
      ) : (
        <>
          <TripLine housing={housing} limits={limits} people={people} />
          {!housing.inZone && <Verdict housing={housing} limits={limits} people={people} />}
        </>
      )}
      <ViewLink to={{ space: "homes", home: housing.id }} className={buttonVariants()}>
        Ouvrir la fiche
      </ViewLink>
    </section>
  );
}
