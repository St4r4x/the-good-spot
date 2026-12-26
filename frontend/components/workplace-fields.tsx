"use client";

import { PersonBadge } from "@/components/person-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TravelMode } from "@/lib/api";
import { peopleOf } from "@/lib/people";
import {
  DEFAULT_ARRIVAL,
  travelSettings,
  type SavedWorkplaces,
  type TravelSettings,
} from "@/lib/sync";
import { cn } from "@/lib/utils";
import { Bike, Bus, Car, Check, Footprints } from "lucide-react";
import type { ReactNode } from "react";

const TRAVEL_MODES: { value: TravelMode; label: string; Icon: typeof Bus }[] = [
  { value: "transit", label: "Transports", Icon: Bus },
  { value: "walk", label: "Marche", Icon: Footprints },
  { value: "bicycle", label: "Vélo", Icon: Bike },
  { value: "drive", label: "Voiture", Icon: Car },
];

export const EMPTY_WORKPLACES: SavedWorkplaces = {
  address1: "",
  address2: "",
  minutes: "30",
  modes: ["transit"],
  arriveAt: DEFAULT_ARRIVAL,
};

type FieldsProps = {
  value: SavedWorkplaces;
  onChange: (value: SavedWorkplaces) => void;
};

type PeopleFieldsProps = FieldsProps & {
  // Addresses as understood by the geocoder, once known.
  resolved?: [string | null, string | null];
  isFirstNameRequired?: boolean;
};

export function PeopleFields({
  value,
  onChange,
  resolved = [null, null],
  isFirstNameRequired = false,
}: PeopleFieldsProps) {
  const people = peopleOf(value);
  return ([0, 1] as const).map((i) => {
    const n = (i + 1) as 1 | 2;
    const required = isFirstNameRequired && i === 0;
    return (
      <div
        key={n}
        className={cn(
          "flex flex-col gap-3 rounded-xl border-2 p-3",
          i === 0 ? "border-person1" : "border-person2"
        )}
      >
        <div className="flex items-end gap-3">
          <PersonBadge person={people[i]} index={i} className="mb-1 size-9 text-base" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor={`name${n}`}>
              <span>
                {i === 0 ? "Votre prénom" : "Son prénom"}
                {!required && (
                  <span className="font-normal text-muted-foreground"> (facultatif)</span>
                )}
              </span>
            </Label>
            <Input
              id={`name${n}`}
              value={value[`name${n}`] ?? ""}
              onChange={(e) => onChange({ ...value, [`name${n}`]: e.target.value })}
              autoComplete={i === 0 ? "given-name" : "off"}
              maxLength={40}
              required={required}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`address${n}`}>Lieu de travail {n}</Label>
          <Input
            id={`address${n}`}
            value={value[`address${n}`]}
            onChange={(e) => onChange({ ...value, [`address${n}`]: e.target.value })}
            placeholder="Numéro, rue et ville"
            autoComplete="off"
            required
          />
          {resolved[i] && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Check aria-hidden className="size-3.5 shrink-0 text-primary" />
              {resolved[i]}
            </p>
          )}
        </div>
      </div>
    );
  });
}

type TravelSettingsFieldsProps = {
  id: string;
  title: string;
  minutesLabel: ReactNode;
  arrivalLabel: ReactNode;
  value: TravelSettings;
  onChange: (value: TravelSettings) => void;
};

function TravelSettingsFields({
  id,
  title,
  minutesLabel,
  arrivalLabel,
  value,
  onChange,
}: TravelSettingsFieldsProps) {
  function toggleMode(mode: TravelMode) {
    const modes = value.modes.includes(mode)
      ? value.modes.filter((m) => m !== mode)
      : [...value.modes, mode];
    onChange({ ...value, modes });
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-2 text-sm leading-none font-semibold">{title}</legend>
      <div className="grid grid-cols-2 gap-2">
        {TRAVEL_MODES.map(({ value: mode, label, Icon }) => {
          const selected = value.modes.includes(mode);
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleMode(mode)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                selected
                  ? "border-foreground bg-foreground text-card"
                  : "border-input bg-background text-foreground hover:bg-muted"
              )}
            >
              <Icon aria-hidden className="size-4" />
              {label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>{minutesLabel}</Label>
        <Input
          id={id}
          type="number"
          min={1}
          max={60}
          value={value.minutes}
          onChange={(e) => onChange({ ...value, minutes: e.target.value })}
          className="w-20"
          required
        />
        <span aria-hidden className="text-sm text-muted-foreground">
          min
        </span>
      </div>
      {value.modes.includes("transit") && (
        <div className="flex items-center gap-2">
          <Label htmlFor={`${id}-arrival`}>{arrivalLabel}</Label>
          <Input
            id={`${id}-arrival`}
            type="time"
            value={value.arriveAt}
            onChange={(e) => onChange({ ...value, arriveAt: e.target.value })}
            className="w-28"
            required
          />
        </div>
      )}
    </fieldset>
  );
}

export function TravelFields({ value, onChange }: FieldsProps) {
  const people = peopleOf(value);
  const [settings1] = travelSettings(value);
  const { settings2 } = value;
  const title = (i: 0 | 1) =>
    value[i === 0 ? "name1" : "name2"]?.trim()
      ? `Trajet de ${people[i].label}`
      : `Trajet vers ${people[i].inSentence}`;
  const maxLabel = (i: 0 | 1) => (
    <span>
      Max<span className="sr-only"> : {title(i)}, en minutes</span>
    </span>
  );
  const arrivalLabel = (i: 0 | 1) => (
    <span>
      Arriver au travail à{settings2 && <span className="sr-only"> : {title(i)}</span>}
    </span>
  );

  return (
    <>
      <TravelSettingsFields
        id="minutes"
        title={settings2 ? title(0) : "Moyens de transport"}
        minutesLabel={settings2 ? maxLabel(0) : "Temps de trajet max"}
        arrivalLabel={arrivalLabel(0)}
        value={settings1}
        onChange={(settings) => onChange({ ...value, ...settings })}
      />
      {settings2 && (
        <TravelSettingsFields
          id="minutes2"
          title={title(1)}
          minutesLabel={maxLabel(1)}
          arrivalLabel={arrivalLabel(1)}
          value={settings2}
          onChange={(settings) => onChange({ ...value, settings2: settings })}
        />
      )}
      {travelSettings(value).some(({ modes }) => modes.includes("transit")) && (
        <p className="text-xs text-muted-foreground">
          En transports : trajets d&apos;un mardi ordinaire, d&apos;après les horaires officiels.
        </p>
      )}
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={settings2 !== undefined}
          onChange={(e) =>
            onChange({ ...value, settings2: e.target.checked ? settings1 : undefined })
          }
          className="size-4 cursor-pointer accent-primary"
        />
        Réglages différents pour chacun
      </label>
    </>
  );
}
