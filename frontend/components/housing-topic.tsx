"use client";

import { AidsDetails } from "@/components/aids-details";
import { AidsPages } from "@/components/aids-pages";
import type { Buyer } from "@/components/buyer-questions";
import { HomeSchools } from "@/components/home-schools";
import { ListingForm } from "@/components/housing-fields";
import type { HousingSheetProps } from "@/components/housing-sheet";
import { ItinerarySteps } from "@/components/itineraries";
import type { ShownPlace } from "@/components/map/isochrone-map";
import { MyPlaceTime } from "@/components/my-place-time";
import { MY_PLACES_HINT, MyPlaces, type MyPlacesProps } from "@/components/my-places";
import { NearestPlaces } from "@/components/nearest-places";
import { PoiTypes } from "@/components/poi-types";
import { PriceDetails } from "@/components/price-details";
import { Recompute } from "@/components/recompute";
import { SubPage } from "@/components/sub-page";
import { LINK_CLASS, ViewLink } from "@/components/view-link";
import type { PoiGroup } from "@/lib/api";
import { gapMinutes, isTownOnly, splitHome, totalMinutes, type HousingMarker } from "@/lib/housing";
import { tripTimes } from "@/lib/trip";
import { isUntraced } from "@/lib/trip-lines";
import { cn } from "@/lib/utils";
import type { AidsStep, Topic } from "@/lib/view";
import { MapPin } from "lucide-react";
import type { ReactNode } from "react";

const TITLES: Record<Exclude<Topic, "aides">, string> = {
  trajets: "Trajets",
  prix: "Prix et énergie",
  ecoles: "Écoles",
  autour: "Autour",
  lieux: "Nos lieux",
  annonce: "Annonce et notes",
};

// What asking for the trips again would bring.
function missingTrips({ itineraries }: HousingMarker): string | null {
  if (itineraries.includes(null)) return "Chercher l'itinéraire";
  const isKnown = itineraries.every((trip) => trip && !isUntraced(trip));
  return isKnown ? null : "Dessiner les trajets";
}

function Trips({ housing, people, hasZone, onRecompute }: HousingSheetProps) {
  if (housing.timesOutdated) {
    return (
      <div className="pt-3 text-sm">
        <p>Trajets calculés avec vos anciens réglages.</p>
        {hasZone && <Recompute text="Recalculer" housing={housing} onRecompute={onRecompute} />}
      </div>
    );
  }
  const missing = missingTrips(housing);
  return (
    <div className="flex flex-col items-start pt-1">
      <FromCentre housing={housing} />
      <p className="text-sm text-muted-foreground">
        Total : {totalMinutes(housing)} min · Écart : {gapMinutes(housing)} min
      </p>
      <ItinerarySteps itineraries={housing.itineraries} times={tripTimes(housing)} people={people} />
      {hasZone && missing && <Recompute text={missing} housing={housing} onRecompute={onRecompute} />}
      <ViewLink to={{ space: "map", home: housing.id }} className={cn(LINK_CLASS, "md:hidden")}>
        <MapPin aria-hidden className="size-4.5" />
        Voir sur la carte
      </ViewLink>
    </div>
  );
}

const FromCentre = ({ housing }: { housing: HousingMarker }) =>
  isTownOnly(housing) && <p className="pb-1 text-sm">Temps calculés depuis le centre de la ville.</p>;

// Reached by its own link: the sheet leads to the other screen.
function RoughPlace({ housing }: { housing: HousingMarker }) {
  return (
    <div className="flex flex-col items-start gap-1 pt-2 text-[15px]">
      <p>Seule la ville est connue.</p>
      <ViewLink to={{ space: "homes", home: housing.id, isPlacing: true }} className={LINK_CLASS}>
        Préciser le lieu
      </ViewLink>
    </div>
  );
}

type HousingTopicProps = {
  topic: Topic;
  step?: AidsStep;
  sheet: HousingSheetProps;
  buyer: Buyer;
  myPlaces: Omit<MyPlacesProps, "describe">;
  onTypesChange: (groups: PoiGroup[]) => void;
  onShowPlace: (place: ShownPlace) => void;
};

// The rest of what is known about a housing on one subject.
export function HousingTopic({
  topic,
  step,
  sheet,
  buyer,
  myPlaces,
  onTypesChange,
  onShowPlace,
}: HousingTopicProps) {
  const { housing, nearest, poiGroups } = sheet;
  const { street } = splitHome(housing);
  if (topic === "aides") {
    return (
      <AidsPages
        base={{ space: "homes", home: housing.id, topic }}
        step={step}
        parentLabel={street}
        lastLabel="Voir nos aides"
        buyer={buyer}
      >
        {(answers) => <AidsDetails housing={housing} answers={answers} />}
      </AidsPages>
    );
  }
  const content: Record<typeof topic, () => ReactNode> = {
    trajets: () => <Trips {...sheet} />,
    prix: () => <PriceDetails {...sheet} />,
    ecoles: () => <HomeSchools housing={housing} onShow={(school) => onShowPlace({ school, housing })} />,
    autour: () => (
      <>
        {nearest.length > 0 && (
          <div className="pt-1 pb-4">
            <p className="pb-2 text-sm text-muted-foreground">Le plus proche, à vol d&apos;oiseau</p>
            <NearestPlaces places={nearest} onShow={(poi) => onShowPlace({ poi, housing })} />
          </div>
        )}
        <h3 className="border-t border-border pt-4 pb-3 font-bold first:border-t-0">
          Ce qui compte pour vous
        </h3>
        <PoiTypes selected={poiGroups} onChange={onTypesChange} />
      </>
    ),
    lieux: () => (
      <div className="pt-1">
        <FromCentre housing={housing} />
        <p className="pb-3 text-sm text-muted-foreground">{MY_PLACES_HINT}</p>
        <MyPlaces {...myPlaces} describe={(place) => <MyPlaceTime place={place} housing={housing} />} />
      </div>
    ),
    annonce: () => <ListingForm {...sheet} />,
  };
  return (
    <SubPage
      parent={{ space: "homes", home: housing.id }}
      parentLabel={street}
      title={topic === "prix" && sheet.goal === "rent" ? "Loyer et énergie" : TITLES[topic]}
    >
      {isTownOnly(housing) && (topic === "ecoles" || topic === "autour") ? (
        <RoughPlace housing={housing} />
      ) : (
        content[topic]()
      )}
    </SubPage>
  );
}
