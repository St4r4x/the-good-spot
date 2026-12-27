"use client";

import type { PoiGroup } from "@/lib/api";
import { placesDate } from "@/lib/places";
import { POI_GROUP_ICONS, POI_GROUP_LABELS, POI_THEMES } from "@/lib/pois";
import { cn } from "@/lib/utils";
import { useEffect, useState, type ComponentProps } from "react";

// `aria-pressed` is left out for one that is not a filter.
export function Chip({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none",
        props["aria-pressed"]
          ? "border-foreground bg-muted ring-1 ring-foreground"
          : "border-border bg-card hover:bg-muted",
        props["aria-pressed"] === false && "text-muted-foreground hover:text-foreground",
        className
      )}
    />
  );
}

export type ChosenTypes = {
  selected: PoiGroup[];
  onChange: (groups: PoiGroup[]) => void;
};

type TypeChipProps = ChosenTypes & { group: PoiGroup; className?: string };

export function TypeChip({ group, selected, onChange, className }: TypeChipProps) {
  const Icon = POI_GROUP_ICONS[group];
  const isSelected = selected.includes(group);
  return (
    <Chip
      aria-pressed={isSelected}
      onClick={() => onChange(isSelected ? selected.filter((g) => g !== group) : [...selected, group])}
      className={className}
    >
      <Icon aria-hidden className="size-4" />
      {POI_GROUP_LABELS[group]}
    </Chip>
  );
}

const SOURCE_LINK = "underline underline-offset-2";

function Sources() {
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => {
    placesDate().then(setDate);
  }, []);
  if (!date) return null;
  return (
    <p className="text-xs text-muted-foreground">
      Lieux d&apos;Île-de-France relevés sur OpenStreetMap le{" "}
      {new Date(date).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "UTC" })}. Padels,
      salles de sport et piscines complétés avec{" "}
      <a href="https://overturemaps.org" className={SOURCE_LINK}>
        Overture Maps
      </a>
      . Écoles :{" "}
      <a href="https://data.education.gouv.fr" className={SOURCE_LINK}>
        ministère de l&apos;Éducation nationale
      </a>
      ; secteurs : villes de Paris (
      <a href="https://opendatacommons.org/licenses/odbl/" className={SOURCE_LINK}>
        ODbL
      </a>
      ), Argenteuil, Clichy, Meudon et Sèvres.
    </p>
  );
}

// What matters around a home: on the map, and as the nearest one of each housing.
export function PoiTypes(chosen: ChosenTypes) {
  return (
    <div className="flex flex-col gap-4">
      {POI_THEMES.map(({ label, groups }) => (
        <div key={label} role="group" aria-label={label}>
          <p aria-hidden className="mb-2 text-sm font-semibold">
            {label}
          </p>
          <div className="flex flex-wrap gap-2">
            {groups.map((group) => (
              <TypeChip key={group} group={group} {...chosen} />
            ))}
          </div>
        </div>
      ))}
      <Sources />
    </div>
  );
}
