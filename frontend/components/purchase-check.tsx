"use client";

import { BuyerAids } from "@/components/buyer-aids";
import { BuyerForm } from "@/components/buyer-form";
import { Choice } from "@/components/choice";
import { aidPlace, aidsFor, type Aid } from "@/lib/aids";
import type { BuyerAnswers, SavedAnswers } from "@/lib/buyer";
import {
  countLabels,
  energyLabels,
  labelsOfSize,
  LETTERS,
  type EnergyLabel,
} from "@/lib/energy";
import type { Home, HousingMarker } from "@/lib/housing";
import { distanceLabel } from "@/lib/pois";
import { MARKETS, SALES, type Market } from "@/lib/price-grid";
import {
  comparePrice,
  isRent,
  neighboursOf,
  newPriceLabel,
  priceByMeter,
  pricePositions,
  pricesAround,
  SALES_LABELS,
  trendLabel,
  type AreaPrices,
  type Neighbours,
} from "@/lib/prices";
import { cn } from "@/lib/utils";
import { House } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

const number = (n: number) => n.toLocaleString("fr-FR");

// From YYYY-MM.
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-0.5 border-t border-border py-2">
      <h4 className="text-muted-foreground">{title}</h4>
      {children}
    </li>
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
    return <p>Ajoutez {price === null ? "le prix et la surface" : "la surface"} plus bas pour comparer.</p>;
  }
  if (isRent(housing.details)) {
    return <p>Ce montant ressemble à un loyer : la comparaison ne vaut que pour un achat.</p>;
  }
  const byMeter = price === null ? undefined : priceByMeter(price, surface);
  const neighbours = neighboursOf(area, surface);
  const compared = price !== null && neighbours && comparePrice(price, surface, neighbours, market);
  return (
    <>
      {byMeter !== undefined && <p className="text-base font-bold">{number(byMeter)} €/m²</p>}
      {compared && <p className="font-semibold">{compared.label}</p>}
      {neighbours ? (
        <>
          {!compared && (
            <>
              <p className="font-semibold">{number(neighbours.middle)} €/m² pour les {sales}</p>
              <p>Ajoutez le prix plus bas pour comparer.</p>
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

const newPricesAround = (home: Home) => pricesAround(home, "new");

// A new flat among the new ones, then what old ones cost in the same place.
function NewPrice({ old, housing }: { old: AreaPrices; housing: HousingMarker }) {
  const { surface } = housing.details;
  const area = useAnswer(newPricesAround, housing);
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

function Energy({ labels, surface }: { labels: EnergyLabel[]; surface: number | null }) {
  if (!labels.length) {
    return (
      <p>Aucune étiquette connue à cette adresse depuis juillet 2021. Le vendeur doit vous la donner.</p>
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

type Answer<T> = T | null | "loading" | "error";

function useAnswer<T>(ask: (home: Home) => Promise<T | null>, home: Home): Answer<T> {
  const [answer, setAnswer] = useState<Answer<T>>("loading");
  const { lat, lon, resolvedAddress } = home;
  useEffect(() => {
    let isCurrent = true;
    ask({ lat, lon, resolvedAddress }).then(
      (found) => isCurrent && setAnswer(found),
      () => isCurrent && setAnswer("error")
    );
    return () => {
      isCurrent = false;
    };
  }, [ask, lat, lon, resolvedAddress]);
  return answer;
}

const newAidPlace = (home: Home) => aidPlace(home, true);
const oldAidPlace = (home: Home) => aidPlace(home, false);

export type Buyer = {
  answers: SavedAnswers;
  // Resolves to false when they are not in the database. Null erases them.
  onSave: (answers: BuyerAnswers | null) => Promise<boolean>;
};

const LINK_BUTTON =
  "flex min-h-11 cursor-pointer items-center self-start font-semibold text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 md:min-h-7";

function AidsSummary({ aids }: { aids: Aid[] }) {
  const amounts = aids.filter(({ kind, isAmount }) => kind === "here" && isAmount);
  if (!amounts.length) return <p>Aucun montant connu d&apos;avance, mais d&apos;autres aides.</p>;
  return amounts.map(({ name, value }) => (
    <p key={name} className="font-semibold">
      {name} : {value}
    </p>
  ));
}

function describe({ isNew, details: { price } }: HousingMarker, { people }: BuyerAnswers): string {
  const flat = `Appartement ${isNew ? "neuf" : "ancien"}${price === null ? "" : ` à ${number(price)} €`}`;
  return `${flat}, ${people === 8 ? "8 personnes ou plus" : `${people} personne${people > 1 ? "s" : ""}`}`;
}

// Which aids they can have to buy this housing, from a few questions asked once.
function Aids({ housing, buyer: { answers, onSave } }: { housing: HousingMarker; buyer: Buyer }) {
  const id = useId();
  const place = useAnswer(housing.isNew ? newAidPlace : oldAidPlace, housing);
  const [view, setView] = useState<"closed" | "form" | "aids">("closed");
  const headingRef = useRef<HTMLHeadingElement>(null);

  // What opens is under the button, often out of sight on a phone.
  useEffect(() => {
    if (view === "closed") return;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView?.({ block: "start" });
  }, [view]);

  if (place === null) return null;
  const given = typeof answers === "object" ? answers : null;
  const isOpen = view !== "closed";
  const aids =
    given && typeof place === "object"
      ? aidsFor(given, { price: housing.details.price, isNew: housing.isNew }, place)
      : null;

  return (
    <Row title="Aides">
      {answers === "error" ? (
        <p role="alert">Vos réponses n&apos;ont pas pu être chargées. Rechargez la page.</p>
      ) : place === "error" ? (
        <p role="alert">Les aides n&apos;ont pas pu être chargées.</p>
      ) : (
        <>
          {!given && <p>Prêt à taux zéro, prêt Action Logement… Quelques questions suffisent.</p>}
          {given && (aids ? <AidsSummary aids={aids} /> : <p role="status">Calcul de vos aides…</p>)}
          {(!given || aids) && (
            <button
              type="button"
              onClick={() => setView(isOpen ? "closed" : given ? "aids" : "form")}
              aria-expanded={isOpen}
              aria-controls={`${id}-aids`}
              className={LINK_BUTTON}
            >
              {isOpen ? "Fermer" : given ? "Voir le détail de nos aides" : "Trouver nos aides"}
            </button>
          )}
        </>
      )}
      <div id={`${id}-aids`}>
        {isOpen && (
          <section aria-labelledby={`${id}-title`} className="border-t border-border pt-3 pb-1">
            <h5
              id={`${id}-title`}
              ref={headingRef}
              tabIndex={-1}
              className="scroll-mt-4 font-heading text-lg font-bold outline-none"
            >
              Nos aides à l&apos;achat
            </h5>
            {view === "form" ? (
              <>
                <p className="text-muted-foreground">
                  Quelques questions, une seule fois pour tous vos logements.
                </p>
                <BuyerForm
                  answers={given}
                  onSave={async (values) => {
                    const isSaved = await onSave(values);
                    if (isSaved) setView(values ? "aids" : "closed");
                    return isSaved;
                  }}
                  onCancel={() => setView(given ? "aids" : "closed")}
                />
              </>
            ) : (
              given &&
              aids && (
                <>
                  <p className="text-muted-foreground">{describe(housing, given)}</p>
                  <button type="button" onClick={() => setView("form")} className={LINK_BUTTON}>
                    Modifier nos réponses
                  </button>
                  <BuyerAids aids={aids} />
                </>
              )
            )}
          </section>
        )}
      </div>
    </Row>
  );
}

const MARKET_OPTIONS = [
  { value: "old", label: "Ancien" },
  { value: "new", label: "Neuf" },
];

type PurchaseCheckProps = {
  housing: HousingMarker;
  buyer: Buyer;
  // Resolves to false when it is not in the database.
  onSaveIsNew: (isNew: boolean) => Promise<boolean>;
};

// For a flat to buy: its price among those of the sales around, its energy label and the aids.
export function PurchaseCheck({ housing, buyer, onSaveIsNew }: PurchaseCheckProps) {
  const id = useId();
  const area = useAnswer(pricesAround, housing);
  const labels = useAnswer(energyLabels, housing);
  const [isUnsaved, setIsUnsaved] = useState(false);
  if (area === null && labels === null) return null;
  const { isNew, details } = housing;
  return (
    <section aria-labelledby={id} className="mt-2 rounded-lg bg-card px-3 py-2 text-xs">
      <h3 id={id} className="pb-2 text-sm font-semibold">
        Est-ce un bon achat ?
      </h3>
      <div className="pb-2">
        <Choice
          title="Ancien ou neuf"
          isTitleHidden
          options={MARKET_OPTIONS}
          value={isNew ? "new" : "old"}
          onChange={async (value) => setIsUnsaved(!(await onSaveIsNew(value === "new")))}
        />
        {isUnsaved && (
          <p role="alert" className="pt-1 text-destructive">
            Ce choix n&apos;a pas pu être enregistré. Réessayez.
          </p>
        )}
      </div>
      <ul>
        {area !== null && (
          <Row title="Prix">
            {area === "loading" && <PricesLoading />}
            {area === "error" && <PricesError />}
            {typeof area === "object" &&
              (isNew ? (
                <NewPrice old={area} housing={housing} />
              ) : (
                <Price area={area} market="old" housing={housing} />
              ))}
          </Row>
        )}
        {isNew ? (
          <Row title="Énergie">
            <p className="font-semibold">Étiquette connue à la livraison</p>
            {area !== null && (
              <p className="text-muted-foreground">
                En Île-de-France, presque tous les appartements neufs sont classés A, B ou C.
              </p>
            )}
          </Row>
        ) : (
          labels !== null && (
            <Row title="Énergie">
              {labels === "loading" && <p role="status">Recherche des étiquettes énergie…</p>}
              {labels === "error" && (
                <p role="alert">Les étiquettes énergie n&apos;ont pas pu être chargées.</p>
              )}
              {typeof labels === "object" && <Energy labels={labels} surface={details.surface} />}
            </Row>
          )
        )}
        {!isRent(details) && <Aids key={isNew ? "new" : "old"} housing={housing} buyer={buyer} />}
      </ul>
      <div className="border-t border-border pt-2 text-muted-foreground">
        {area !== null && typeof area === "object" && (
          <p>
            Ventes d&apos;appartements : DGFiP, jusqu&apos;à {monthLabel(area.until)},{" "}
            {isNew && "TVA comprise, "}sans les frais de notaire ni ceux d&apos;agence payés par
            l&apos;acheteur. Un repère, pas une estimation.
          </p>
        )}
        {labels !== null && typeof labels === "object" && <p>Étiquettes énergie : ADEME.</p>}
      </div>
    </section>
  );
}
