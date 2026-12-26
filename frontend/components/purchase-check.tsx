import {
  countLabels,
  energyLabels,
  labelsOfSize,
  LETTERS,
  type EnergyLabel,
} from "@/lib/energy";
import type { Home, HousingMarker } from "@/lib/housing";
import { distanceLabel } from "@/lib/pois";
import { SALES } from "@/lib/price-grid";
import {
  comparePrice,
  isRent,
  neighboursOf,
  priceByMeter,
  pricePositions,
  pricesAround,
  trendLabel,
  type AreaPrices,
  type Neighbours,
} from "@/lib/prices";
import { cn } from "@/lib/utils";
import { House } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";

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
function PriceLine({ neighbours, byMeter }: { neighbours: Neighbours; byMeter?: number }) {
  const { low, middle, high, home } = pricePositions(neighbours, byMeter);
  const text = [neighbours.low, neighbours.high].map(number);
  return (
    <div
      role="img"
      aria-label={`La moitié des ventes voisines est entre ${text[0]} et ${text[1]} €/m²`}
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

function Price({ area, housing }: { area: AreaPrices; housing: HousingMarker }) {
  const { price, surface } = housing.details;
  if (surface === null) {
    return <p>Ajoutez {price === null ? "le prix et la surface" : "la surface"} plus bas pour comparer.</p>;
  }
  const byMeter = price === null ? undefined : priceByMeter(price, surface);
  if (byMeter !== undefined && isRent(byMeter)) {
    return <p>Ce montant ressemble à un loyer : la comparaison ne vaut que pour un achat.</p>;
  }
  const neighbours = neighboursOf(area, surface);
  const compared = price !== null && neighbours && comparePrice(price, surface, neighbours);
  return (
    <>
      {byMeter !== undefined && <p className="text-base font-bold">{number(byMeter)} €/m²</p>}
      {compared && <p className="font-semibold">{compared.label}</p>}
      {neighbours ? (
        <>
          {!compared && (
            <>
              <p className="font-semibold">{number(neighbours.middle)} €/m² pour les ventes voisines</p>
              <p>Ajoutez le prix plus bas pour comparer.</p>
            </>
          )}
          <PriceLine neighbours={neighbours} byMeter={byMeter} />
          <p className="text-muted-foreground">
            La moitié des {SALES} ventes voisines, de taille semblable, est dans la partie foncée.
            Toutes sont à moins de {distanceLabel(neighbours.meters)}, depuis {monthLabel(area.from)}.
          </p>
        </>
      ) : (
        <p>Pas assez de ventes d&apos;appartements de cette taille à moins de 1 km pour comparer.</p>
      )}
      {area.trend && <p className="text-muted-foreground">{trendLabel(area.trend)}</p>}
    </>
  );
}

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

// For a flat to buy: its price among those of the sales around, and its energy label.
export function PurchaseCheck({ housing }: { housing: HousingMarker }) {
  const id = useId();
  const area = useAnswer(pricesAround, housing);
  const labels = useAnswer(energyLabels, housing);
  if (area === null && labels === null) return null;
  return (
    <section aria-labelledby={id} className="mt-2 rounded-lg bg-card px-3 py-2 text-xs">
      <h3 id={id} className="pb-2 text-sm font-semibold">
        Est-ce un bon achat ?
      </h3>
      <ul>
        {area !== null && (
          <Row title="Prix">
            {area === "loading" && <p role="status">Recherche des ventes voisines…</p>}
            {area === "error" && <p role="alert">Les prix de vente n&apos;ont pas pu être chargés.</p>}
            {typeof area === "object" && <Price area={area} housing={housing} />}
          </Row>
        )}
        {labels !== null && (
          <Row title="Énergie">
            {labels === "loading" && <p role="status">Recherche des étiquettes énergie…</p>}
            {labels === "error" && (
              <p role="alert">Les étiquettes énergie n&apos;ont pas pu être chargées.</p>
            )}
            {typeof labels === "object" && <Energy labels={labels} surface={housing.details.surface} />}
          </Row>
        )}
      </ul>
      <div className="border-t border-border pt-2 text-muted-foreground">
        {area !== null && typeof area === "object" && (
          <p>
            Ventes d&apos;appartements : DGFiP, jusqu&apos;à {monthLabel(area.until)}, sans les frais de
            notaire ni ceux d&apos;agence payés par l&apos;acheteur. Un repère, pas une estimation.
          </p>
        )}
        {labels !== null && typeof labels === "object" && <p>Étiquettes énergie : ADEME.</p>}
      </div>
    </section>
  );
}
