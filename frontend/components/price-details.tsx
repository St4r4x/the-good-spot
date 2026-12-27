"use client";

import { PriceForm, type EditableHousing } from "@/components/housing-fields";
import {
  countLabels,
  energyLabels,
  labelsOfSize,
  LETTERS,
  type EnergyLabel,
} from "@/lib/energy";
import { rentByMeter } from "@/lib/home-facts";
import { isTownOnly, type HousingMarker } from "@/lib/housing";
import type { HousingDetails } from "@/lib/housing-details";
import { distanceLabel } from "@/lib/pois";
import { MARKETS, SALES, type Market } from "@/lib/price-grid";
import {
  comparePrice,
  isRent,
  neighboursOf,
  newPriceLabel,
  priceByMeter,
  pricePositions,
  SALES_LABELS,
  trendLabel,
  type AreaPrices,
  type Neighbours,
} from "@/lib/prices";
import { useAnswer, type Answer } from "@/lib/use-answer";
import { noAnswer, usePrices } from "@/lib/use-home";
import { cn } from "@/lib/utils";
import { House } from "lucide-react";
import type { ReactNode } from "react";

const number = (n: number) => n.toLocaleString("fr-FR");

// From YYYY-MM.
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1 border-t border-border pt-4">
      <h3 className="text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

// Where half of the sales are, and the housing among them.
function PriceLine({
  neighbours,
  byMeter,
  sales,
}: {
  neighbours: Neighbours;
  byMeter?: number;
  sales: string;
}) {
  const { low, middle, high, home } = pricePositions(neighbours, byMeter);
  const text = [neighbours.low, neighbours.high].map(number);
  return (
    <div
      role="img"
      aria-label={`La moitié des ${sales} est entre ${text[0]} et ${text[1]} €/m²`}
      className="my-1 text-muted-foreground"
    >
      <div className="relative h-7">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-muted" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-muted-foreground"
          style={{ left: `${low}%`, width: `${high - low}%` }}
        />
        <div
          className="absolute top-1/2 h-4 w-0.5 -translate-1/2 bg-foreground"
          style={{ left: `${middle}%` }}
        />
        {byMeter !== undefined && (
          <div
            className="absolute top-1/2 flex size-6 -translate-1/2 items-center justify-center rounded-md border-2 border-foreground bg-card text-foreground"
            style={{ left: `${home}%` }}
          >
            <House className="size-3.5" />
          </div>
        )}
      </div>
      <div className="flex">
        <span className="pr-1 text-right" style={{ width: `${(low + middle) / 2}%` }}>
          {text[0]}
        </span>
        <span className="flex-1 text-left" style={{ paddingLeft: `${(high - low) / 4}%` }}>
          {text[1]} €/m²
        </span>
      </div>
    </div>
  );
}

// `area` is about the flats of `market`.
function Price({
  area,
  market,
  housing,
}: {
  area: AreaPrices;
  market: Market;
  housing: HousingMarker;
}) {
  const { price, surface } = housing.details;
  const sales = SALES_LABELS[market];
  if (surface === null) {
    return <p>Ajoutez {price === null ? "le prix et la surface" : "la surface"} pour comparer.</p>;
  }
  if (isRent(housing.details)) {
    return <p>Ce montant ressemble à un loyer : la comparaison ne vaut que pour un achat.</p>;
  }
  const byMeter = price === null ? undefined : priceByMeter(price, surface);
  const neighbours = neighboursOf(area, surface);
  const compared = price !== null && neighbours && comparePrice(price, surface, neighbours, market);
  return (
    <>
      {byMeter !== undefined && <p className="font-heading text-3xl font-bold">{number(byMeter)} €/m²</p>}
      {compared && <p className="font-semibold">{compared.label}</p>}
      {neighbours ? (
        <>
          {!compared && (
            <>
              <p className="font-semibold">{number(neighbours.middle)} €/m² pour les {sales}</p>
              <p>Ajoutez le prix pour comparer.</p>
            </>
          )}
          <PriceLine neighbours={neighbours} byMeter={byMeter} sales={sales} />
          <p className="text-muted-foreground">
            La moitié des {SALES} {sales}, de taille semblable, est dans la partie foncée.
            Toutes sont à moins de {distanceLabel(neighbours.meters)}, depuis {monthLabel(area.from)}.
          </p>
        </>
      ) : (
        <p>
          Pas assez de ventes d&apos;appartements {market === "new" && "neufs "}de cette taille à moins
          de {MARKETS[market].meters / 1000} km pour comparer.
        </p>
      )}
      {area.trend && <p className="text-muted-foreground">{trendLabel(area.trend)}</p>}
    </>
  );
}

// A new flat among the new ones, then what old ones cost in the same place.
function NewPrice({ old, housing }: { old: AreaPrices; housing: HousingMarker }) {
  const { surface } = housing.details;
  const area = usePrices(housing, "new");
  if (area === "error") return <PricesError />;
  if (area === null || area === "loading") return <PricesLoading />;
  const isCompared = surface !== null && !isRent(housing.details);
  const ofOld = isCompared && neighboursOf(old, surface);
  const ofNew = isCompared && neighboursOf(area, surface);
  return (
    <>
      <Price area={area} market="new" housing={housing} />
      {ofOld && (
        <p className="pt-1">
          <span className="font-semibold">
            À côté, l&apos;ancien se vend {number(ofOld.middle)} €/m².
          </span>
          {ofNew && ` ${newPriceLabel(ofNew.middle, ofOld.middle)}`}
        </p>
      )}
    </>
  );
}

const PricesLoading = () => <p role="status">Recherche des ventes voisines…</p>;
const PricesError = () => <p role="alert">Les prix de vente n&apos;ont pas pu être chargés.</p>;

function Letters({ letters }: { letters: string[] }) {
  return (
    <div aria-hidden className="flex gap-1 py-1">
      {LETTERS.map((letter) => (
        <span
          key={letter}
          className={cn(
            "flex size-6 items-center justify-center rounded-md font-bold",
            letters.includes(letter) ? "bg-foreground text-card" : "bg-muted text-muted-foreground"
          )}
        >
          {letter}
        </span>
      ))}
    </div>
  );
}

function labelDetails({ floor, date, yearlyCost }: EnergyLabel): string {
  const when = monthLabel(date);
  const where = floor && `${floor}${floor === 1 ? "er" : "e"} étage, ${when}`;
  const cost = yearlyCost ? ` Environ ${number(yearlyCost)} € d'énergie par an.` : "";
  return `${where || `Établie en ${when}`}.${cost}`;
}

type EnergyProps = {
  labels: EnergyLabel[];
  surface: number | null;
  // Who has to give the label of the flat.
  giver: string;
};

function Energy({ labels, surface, giver }: EnergyProps) {
  if (!labels.length) {
    return (
      <p>
        Aucune étiquette connue à cette adresse depuis juillet 2021. {giver} doit vous la donner.
      </p>
    );
  }
  const similar = surface === null ? [] : labelsOfSize(labels, surface);
  const letters = LETTERS.filter((letter) => similar.some((label) => label.letter === letter));
  return (
    <>
      {surface !== null && <Letters letters={letters} />}
      {similar.length === 1 && (
        <>
          <p className="font-semibold">
            {letters[0]} pour un {number(similar[0].surface)} m² à cette adresse
          </p>
          <p className="text-muted-foreground">{labelDetails(similar[0])}</p>
        </>
      )}
      {similar.length > 1 && (
        <p className="font-semibold">
          {letters.join(" ou ")} : {similar.length} logements de cette taille à cette adresse
        </p>
      )}
      {surface !== null && !similar.length && (
        <p className="font-semibold">Pas d&apos;étiquette pour cette surface</p>
      )}
      <p className="text-muted-foreground">
        {labels.length === 1 ? "La seule étiquette connue" : `Les ${labels.length} étiquettes connues`} à
        cette adresse : {countLabels(labels)}.
      </p>
    </>
  );
}

// The sales around the centre of the town would be those of other districts.
function RoughPrice({ price, surface }: HousingDetails) {
  return (
    <Part title="Prix au m²">
      {price !== null && surface !== null && (
        <p className="font-heading text-3xl font-bold">{number(priceByMeter(price, surface))} €/m²</p>
      )}
      <p>Précisez le lieu sur la fiche pour comparer avec les ventes voisines.</p>
    </Part>
  );
}

// They are those of one building, not of the ones around.
const useLabels = (housing: HousingMarker) =>
  useAnswer(housing.locationMeters === null ? energyLabels : noAnswer, housing);

type EnergyPartProps = { housing: HousingMarker; labels: Answer<EnergyLabel[]>; giver: string };

function EnergyPart({ housing, labels, giver }: EnergyPartProps) {
  if (housing.locationMeters !== null) {
    return (
      <Part title="Énergie">
        <p>Précisez l&apos;adresse sur la fiche pour voir les étiquettes de l&apos;immeuble.</p>
      </Part>
    );
  }
  if (labels === null) return null;
  return (
    <Part title="Énergie">
      {labels === "loading" && <p role="status">Recherche des étiquettes énergie…</p>}
      {labels === "error" && <p role="alert">Les étiquettes énergie n&apos;ont pas pu être chargées.</p>}
      {typeof labels === "object" && (
        <Energy labels={labels} surface={housing.details.surface} giver={giver} />
      )}
    </Part>
  );
}

function Notes({ children }: { children: ReactNode }) {
  return (
    <div className="border-t border-border pt-4 text-[13px] text-muted-foreground empty:hidden">
      {children}
    </div>
  );
}

const ENERGY_SOURCE = <p>Étiquettes énergie : ADEME.</p>;
const PAGE = "flex flex-col gap-5 pt-5 text-sm";

function RentDetails(editable: EditableHousing) {
  const { housing } = editable;
  const { price, surface } = housing.details;
  const labels = useLabels(housing);
  return (
    <div className={PAGE}>
      <PriceForm {...editable} />
      {price !== null && surface !== null && (
        <Part title="Loyer au m²">
          <p className="font-heading text-3xl font-bold">{rentByMeter(price, surface)}</p>
        </Part>
      )}
      {labels === null && housing.locationMeters === null && (
        <p>Les étiquettes énergie ne sont pas connues à cette adresse.</p>
      )}
      <EnergyPart housing={housing} labels={labels} giver="Le propriétaire" />
      <Notes>{labels !== null && typeof labels === "object" && ENERGY_SOURCE}</Notes>
    </div>
  );
}

function SaleDetails(editable: EditableHousing) {
  const { housing } = editable;
  const { isNew } = housing;
  const area = usePrices(housing, "old");
  const labels = useLabels(housing);
  return (
    <div className={PAGE}>
      <PriceForm {...editable} />
      {area === null && labels === null && housing.locationMeters === null && (
        <p>Les prix et les étiquettes énergie ne sont pas connus à cette adresse.</p>
      )}
      {isTownOnly(housing) && !isRent(housing.details) && <RoughPrice {...housing.details} />}
      {area !== null && (
        <Part title="Prix au m²">
          {area === "loading" && <PricesLoading />}
          {area === "error" && <PricesError />}
          {typeof area === "object" &&
            (isNew ? (
              <NewPrice old={area} housing={housing} />
            ) : (
              <Price area={area} market="old" housing={housing} />
            ))}
        </Part>
      )}
      {isNew ? (
        <Part title="Énergie">
          <p className="font-semibold">Étiquette connue à la livraison</p>
          {area !== null && (
            <p className="text-muted-foreground">
              En Île-de-France, presque tous les appartements neufs sont classés A, B ou C.
            </p>
          )}
        </Part>
      ) : (
        <EnergyPart housing={housing} labels={labels} giver="Le vendeur" />
      )}
      <Notes>
        {area !== null && typeof area === "object" && (
          <p>
            Ventes d&apos;appartements : DGFiP, jusqu&apos;à {monthLabel(area.until)},{" "}
            {isNew && "TVA comprise, "}sans les frais de notaire ni ceux d&apos;agence payés par
            l&apos;acheteur. Un repère, pas une estimation.
          </p>
        )}
        {labels !== null && typeof labels === "object" && ENERGY_SOURCE}
      </Notes>
    </div>
  );
}

// What a flat costs, among the sales around when it is for sale, and its energy label.
export function PriceDetails(editable: EditableHousing) {
  return editable.goal === "rent" ? <RentDetails {...editable} /> : <SaleDetails {...editable} />;
}
