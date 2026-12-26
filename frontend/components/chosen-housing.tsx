import { TripLine, Verdict } from "@/components/trip-diagram";
import { buttonVariants } from "@/components/ui/button";
import { ViewLink } from "@/components/view-link";
import { homeTitle } from "@/lib/address";
import type { HousingMarker } from "@/lib/housing";
import { detailsSummary } from "@/lib/housing-details";
import type { Person } from "@/lib/people";
import { useId } from "react";

type ChosenHousingProps = {
  housing: HousingMarker;
  people: [Person, Person];
  limits: [number, number];
  className?: string;
};

// The one touched on the map of a phone, where its sheet would hide the map.
export function ChosenHousing({ housing, people, limits, className }: ChosenHousingProps) {
  const id = useId();
  const summary = detailsSummary(housing.details, housing.isNew);
  return (
    <section aria-labelledby={id} className={className}>
      <div>
        <h2 id={id} className="font-bold">
          {homeTitle(housing.resolvedAddress)}
        </h2>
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
