"use client";

import { FieldError } from "@/components/field-error";
import type { Aim, Landing, PlaceMapProps } from "@/components/map/place-map";
import { PlaceSearch } from "@/components/place-search";
import { PageTitle } from "@/components/sub-page";
import { Button } from "@/components/ui/button";
import { UpLink } from "@/components/view-link";
import { splitAddress } from "@/lib/address";
import type { PolygonFeature } from "@/lib/geo";
import { metersAt, placeNear, TOWN_METERS, zoomFor, type HomePlace } from "@/lib/home-place";
import { splitHome } from "@/lib/housing";
import type { Person } from "@/lib/people";
import type { Found } from "@/lib/place-search";
import { findTownArea, inTown, isInTown, townOutline, type Town, type TownArea } from "@/lib/town";
import { fetchTransit, type Transit } from "@/lib/transit";
import { pointVerdict } from "@/lib/trip";
import { cn } from "@/lib/utils";
import type { View } from "@/lib/view";
import dynamic from "next/dynamic";
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react";

const PlaceMap = dynamic<PlaceMapProps>(
  () => import("@/components/map/place-map").then((m) => m.PlaceMap),
  { ssr: false }
);

// What the pin is on.
type Where =
  // The town, or the zone: nobody said more yet.
  | { kind: "start" }
  // One address, exact or not.
  | { kind: "known"; place: HomePlace }
  // Somewhere around a point. `from` is what was found by its name there.
  | { kind: "near"; lat: number; lon: number; meters: number; from: string | null };

type Looked = HomePlace | null | "error";

// What is common to all those who show this screen.
export type PlacingProps = {
  zone: PolygonFeature | null;
  // Whether a point is in the zone of each person.
  isInside: (point: { lat: number; lon: number }) => [boolean, boolean];
  people: [Person, Person];
};

type PlacePickerProps = PlacingProps & {
  parent: View;
  parentLabel: string;
  title: string;
  children: ReactNode;
  // The town to look in first. Its name is what the listing says when `isTownSaid`.
  town: { name: string; postcode: string | null } | null;
  isTownSaid?: boolean;
  // What is already known.
  start: HomePlace | null;
  // What went wrong with it.
  startProblem?: string | null;
  labels: { near: string; exact: string; town: string; busy: string };
  // Resolves to what went wrong, if anything. Otherwise this screen is left.
  onPick: (place: HomePlace) => Promise<string | null>;
};

const aimOf = ({ lat, lon, meters }: Pick<HomePlace, "lat" | "lon" | "meters">): Aim => ({
  lat,
  lon,
  zoom: zoomFor(lat, meters ?? 0),
});

const aimAtTown = ({ town, outline }: TownArea): Aim =>
  outline
    ? { around: outline, center: [town.lat, town.lon] }
    : { lat: town.lat, lon: town.lon, zoom: 14 };

// Where a housing is: by its name, or by sliding the map under the pin. The way it is said tells
// how precise it is.
export function PlacePicker({
  parent,
  parentLabel,
  title,
  children,
  town: asked,
  isTownSaid,
  start,
  startProblem = null,
  labels,
  onPick,
  zone,
  isInside,
  people,
}: PlacePickerProps) {
  const id = useId();
  const [text, setText] = useState("");
  const [where, setWhere] = useState<Where>(start ? { kind: "known", place: start } : { kind: "start" });
  // The nearest address to the last point that was looked at.
  const [looked, setLooked] = useState<{ where: Where; answer: Looked } | null>(null);
  const [aim, setAim] = useState<Aim | null>(start ? aimOf(start) : zone && { around: zone });
  const [area, setArea] = useState<TownArea | null>(null);
  const [said, setSaid] = useState<Town | null>(null);
  const [transit, setTransit] = useState<Transit | null>(null);
  const [isLifted, setIsLifted] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState(startProblem);
  // What they wait for when they are faster than the answers.
  const areaRef = useRef<Promise<TownArea | null>>(Promise.resolve(null));
  const lookRef = useRef<Promise<Looked>>(Promise.resolve(null));

  const showArea = useEffectEvent((found: TownArea | null) => {
    setArea(found);
    setSaid(found && isTownSaid ? found.town : null);
    // Unless they are already further.
    if (found && where.kind === "start" && !isLifted) setAim(aimAtTown(found));
  });
  const [name, postcode] = [asked?.name, asked?.postcode ?? null];
  useEffect(() => {
    if (!name) return;
    let isCurrent = true;
    const finding = findTownArea(name, postcode).catch(() => null);
    areaRef.current = finding;
    finding.then((found) => isCurrent && showArea(found));
    return () => {
      isCurrent = false;
    };
  }, [name, postcode]);

  useEffect(() => {
    // Without the stations, there are still the streets and the schools.
    fetchTransit().then(setTransit, () => {});
  }, []);

  function look(next: Extract<Where, { kind: "near" }>) {
    setWhere(next);
    setProblem(null);
    const looking = placeNear(next, next.meters).catch((): Looked => "error");
    lookRef.current = looking;
    looking.then((answer) => lookRef.current === looking && setLooked({ where: next, answer }));
  }

  function know(place: HomePlace) {
    setWhere({ kind: "known", place });
    setProblem(null);
    // What is still looked for is about another point.
    lookRef.current = Promise.resolve(place);
  }

  function handleChoose(found: Found) {
    setText(found.name);
    if (found.kind === "exact") {
      know(found.place);
      setAim(aimOf(found.place));
    } else if (found.kind === "town") {
      const { town } = found;
      setText("");
      setWhere({ kind: "start" });
      setProblem(null);
      // Back to the same one.
      if (area?.town.code === town.code) return setAim(aimAtTown(area));
      setArea({ town, outline: null });
      setAim(aimAtTown({ town, outline: null }));
      areaRef.current = Promise.resolve({ town, outline: null });
      townOutline(town).then(
        (outline) => setArea((current) => (current?.town === town ? { town, outline } : current)),
        () => {}
      );
    } else {
      const { lat, lon, meters, from } = found;
      look({ kind: "near", lat, lon, meters, from });
      setAim(aimOf(found));
    }
  }

  function handleLand(landing: Landing | null) {
    setIsLifted(false);
    if (!landing) return;
    const { lat, lon, zoom, isMoved } = landing;
    // An exact address is not less so from further, and a town is not a point.
    if (!isMoved && (where.kind === "start" || (where.kind === "known" && where.place.meters === null))) return;
    if (isMoved) setText("");
    const from = !isMoved && where.kind === "near" ? where.from : null;
    look({ kind: "near", lat, lon, meters: metersAt(lat, zoom), from });
  }

  async function handlePick() {
    setProblem(null);
    setIsBusy(true);
    const place = await (where.kind === "known" ? where.place : lookRef.current);
    // Otherwise the card says it.
    const failure = place && place !== "error" ? await onPick(place) : "";
    if (failure === null) return;
    setIsBusy(false);
    setProblem(failure || null);
  }

  async function handlePickTown() {
    setProblem(null);
    setIsBusy(true);
    const found = await areaRef.current;
    const place = found && (await placeNear(found.town, TOWN_METERS).catch(() => null));
    const failure = place ? await onPick(place) : "Cette ville n'a pas pu être cherchée. Placez la carte.";
    if (failure === null) return;
    setIsBusy(false);
    setProblem(failure);
  }

  const answer: Looked | "loading" =
    where.kind === "known" ? where.place : looked?.where === where ? looked.answer : "loading";
  // The one before is still there, paler, while the next is looked for.
  const shown = answer === "loading" && looked && where.kind === "near" ? looked.answer : answer;
  const isPale = isLifted || (where.kind === "near" && answer === "loading");
  const place = shown !== null && typeof shown === "object" ? shown : null;
  const townName = area?.town.name ?? asked?.name;
  const meters = where.kind === "known" ? where.place.meters : where.kind === "near" ? where.meters : null;

  // Where the listing says it is not.
  const elsewhere =
    said &&
    (where.kind === "start"
      ? area && area.town.code !== said.code && area.town.name
      : place?.townCode && !isInTown(place.townCode, said) && splitAddress(place.address).town);

  let card: { heading: string; hint: string | null; button: ReactNode };
  if (where.kind === "start") {
    card = {
      heading: townName ? `Quelque part ${inTown(townName)}` : "Montrez l'endroit",
      hint: "Cherchez ce que dit l'annonce, ou placez la carte sous l'épingle.",
      button: townName && (
        <Button type="button" variant="outline" disabled={isBusy} onClick={handlePickTown} className="h-12">
          {isBusy ? labels.busy : labels.town}
        </Button>
      ),
    };
  } else if (shown === null) {
    card = { heading: "Pas d'adresse ici", hint: "Placez l'épingle plus près d'une rue.", button: null };
  } else if (shown === "error") {
    card = {
      heading: "L'adresse n'a pas pu être cherchée",
      hint: "Vérifiez votre connexion.",
      button: (
        <Button
          type="button"
          variant="outline"
          onClick={() => where.kind === "near" && look({ ...where })}
          className="h-12"
        >
          Réessayer
        </Button>
      ),
    };
  } else {
    const { street, town } = place
      ? splitHome({ resolvedAddress: place.address, locationMeters: place.meters })
      : { street: "Recherche de l'adresse…", town: null };
    const from = where.kind === "near" ? where.from : null;
    const accuracy = place?.meters
      ? `${from ? `vers ${from}` : "dans le cercle"}, à ${place.meters}\u00a0m\u00a0près`
      : "adresse exacte";
    card = {
      heading: street,
      hint: place && [town, accuracy].filter(Boolean).join(" · "),
      button: (
        <Button type="button" disabled={isBusy} onClick={handlePick} className="h-12">
          {isBusy ? labels.busy : place && place.meters === null ? labels.exact : labels.near}
        </Button>
      ),
    };
  }
  const inside = place && where.kind !== "start" ? isInside(place) : null;

  return (
    <div className="absolute inset-0 flex flex-col bg-card">
      <div className="relative z-10 border-b border-border px-5 pb-3">
        <UpLink to={parent} className="-ml-1.5 min-h-12 w-fit">
          {parentLabel}
        </UpLink>
        <PageTitle>{title}</PageTitle>
        <div className="pt-0.5 pb-3 text-[15px] leading-snug text-muted-foreground">{children}</div>
        <PlaceSearch
          id={id}
          value={text}
          onChange={setText}
          onChoose={handleChoose}
          area={area}
          transit={transit}
          offersTown={where.kind !== "start"}
        />
      </div>
      <div className="relative isolate min-h-32 flex-1 overflow-hidden bg-muted">
        <PlaceMap
          aim={aim}
          zone={zone}
          outline={area?.outline ?? null}
          meters={meters}
          onLift={() => setIsLifted(true)}
          onLand={handleLand}
        />
      </div>
      <div className="flex flex-col gap-3 border-t border-border px-5 pt-3.5 pb-4">
        <div
          aria-live="polite"
          aria-busy={isPale}
          className={cn("transition-opacity duration-150 motion-reduce:transition-none", isPale && "opacity-45")}
        >
          <h3 className="font-bold">{card.heading}</h3>
          <p className="text-sm text-pretty text-muted-foreground empty:hidden">{card.hint}</p>
          {elsewhere ? (
            <p className="pt-1 text-sm font-semibold text-destructive">
              L&apos;annonce dit {said.name}, pas {elsewhere}.
            </p>
          ) : (
            inside && (
              <p
                className={cn(
                  "pt-1 text-sm font-semibold",
                  inside.every(Boolean) ? "text-primary" : "text-destructive"
                )}
              >
                {pointVerdict(inside, people)}
              </p>
            )
          )}
        </div>
        <FieldError>{problem}</FieldError>
        {card.button}
      </div>
    </div>
  );
}
