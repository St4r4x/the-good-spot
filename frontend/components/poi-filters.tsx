"use client";

import type { Poi, PoiGroup } from "@/lib/api";
import { placesDate } from "@/lib/places";
import {
  POI_GROUP_ICONS,
  POI_GROUP_LABELS,
  POI_THEMES,
  sportsInZone,
  visibleGroups,
} from "@/lib/pois";
import { cn } from "@/lib/utils";
import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";

type PoiFiltersProps = {
  selected: PoiGroup[];
  onChange: (groups: PoiGroup[]) => void;
  error: string | null;
  pois: Poi[];
  selectedSports: string[];
  onSportsChange: (sports: string[]) => void;
  isListOpen: boolean;
  onListOpenChange: (isOpen: boolean) => void;
  // The person's own places, at the top of the list.
  myPlaces: ReactNode;
};

type ChipProps = {
  // Left out for a chip that is not a filter.
  pressed?: boolean;
  children: ReactNode;
} & Omit<ComponentProps<"button">, "type" | "className">;

function Chip({ pressed, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      {...props}
      className={cn(
        "pointer-events-auto flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
        pressed
          ? "border-foreground bg-foreground text-card"
          : "border-border bg-card text-foreground hover:bg-muted"
      )}
    >
      {children}
    </button>
  );
}

// Lies over the map: a single scrolling row on mobile, wrapped on desktop.
// `relative` keeps the visually hidden text of its chips inside, instead of
// widening the page.
const ROW = "pointer-events-auto relative flex gap-2 overflow-x-auto px-3 md:pointer-events-none md:flex-wrap md:overflow-visible md:px-0";

export function PoiFilters({
  selected,
  onChange,
  error,
  pois,
  selectedSports,
  onSportsChange,
  isListOpen,
  onListOpenChange,
  myPlaces,
}: PoiFiltersProps) {
  const listId = useId();
  const [date, setDate] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const toggled = <T,>(list: T[], item: T) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  const sportChips = selected.includes("sport") ? sportsInZone(pois) : [];

  useEffect(() => {
    if (isListOpen) placesDate().then(setDate);
  }, [isListOpen]);

  function closeList() {
    onListOpenChange(false);
    openerRef.current?.focus();
  }

  const groupChip = (group: PoiGroup) => {
    const Icon = POI_GROUP_ICONS[group];
    return (
      <Chip
        key={group}
        pressed={selected.includes(group)}
        onClick={() => onChange(toggled(selected, group))}
      >
        <Icon aria-hidden className="size-4" />
        {POI_GROUP_LABELS[group]}
      </Chip>
    );
  };

  return (
    <div
      role="group"
      aria-label="Lieux à afficher sur la carte"
      onKeyDown={(e) => {
        if (isListOpen && e.key === "Escape") closeList();
      }}
      className="relative flex flex-col gap-2"
    >
      <div className={ROW}>
        {/* First, or it would be out of sight on a phone. */}
        <Chip
          ref={openerRef}
          aria-expanded={isListOpen}
          aria-controls={listId}
          onClick={() => onListOpenChange(!isListOpen)}
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          Lieux<span className="sr-only"> : choisir les types</span>
        </Chip>
        {visibleGroups(selected).map(groupChip)}
      </div>
      {isListOpen && (
        // Over the rest, so that the map does not move.
        <div
          id={listId}
          className="pointer-events-auto absolute inset-x-3 top-13 z-10 flex max-h-[55dvh] flex-col gap-4 overflow-y-auto rounded-xl bg-card p-4 shadow-floating md:right-auto md:left-0 md:max-h-[70dvh] md:w-[440px]"
        >
          <div className="flex items-start gap-2">
            <div className="flex-1 text-sm">
              <h2 className="font-semibold">Mes lieux</h2>
              <p className="mt-1 text-muted-foreground">
                Un club, une crèche, des proches : chaque logement testé donne le temps pour y
                aller.
              </p>
            </div>
            <button
              type="button"
              onClick={closeList}
              aria-label="Fermer la liste des lieux"
              className="-mt-2 -mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {myPlaces}
          <p className="border-t border-border pt-4 text-sm text-muted-foreground">
            Les types de lieux choisis ici s&apos;affichent sur la carte, et chaque logement testé
            donne la distance au plus proche.
          </p>
          {POI_THEMES.map(({ label, groups }) => (
            <div key={label} role="group" aria-label={label}>
              <p aria-hidden className="mb-2 text-sm font-semibold">
                {label}
              </p>
              <div className="flex flex-wrap gap-2">{groups.map(groupChip)}</div>
            </div>
          ))}
          {date && (
            <p className="text-xs text-muted-foreground">
              Lieux d&apos;Île-de-France relevés sur OpenStreetMap le{" "}
              {new Date(date).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "UTC" })}.
              Padels, salles de sport et piscines complétés avec{" "}
              <a href="https://overturemaps.org" className="underline underline-offset-2">
                Overture Maps
              </a>
              . Écoles :{" "}
              <a href="https://data.education.gouv.fr" className="underline underline-offset-2">
                ministère de l&apos;Éducation nationale
              </a>
              ; secteurs : villes de Paris (
              <a
                href="https://opendatacommons.org/licenses/odbl/"
                className="underline underline-offset-2"
              >
                ODbL
              </a>
              ), Argenteuil, Clichy, Meudon et Sèvres.
            </p>
          )}
        </div>
      )}
      {sportChips.length > 0 && (
        <div role="group" aria-label="Sports" className={ROW}>
          {sportChips.map((label) => (
            <Chip
              key={label}
              pressed={selectedSports.includes(label)}
              onClick={() => onSportsChange(toggled(selectedSports, label))}
            >
              {label}
            </Chip>
          ))}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="mx-3 w-fit rounded-lg bg-card px-3 py-2 text-sm text-destructive shadow-floating md:mx-0"
        >
          {error}
        </p>
      )}
    </div>
  );
}
