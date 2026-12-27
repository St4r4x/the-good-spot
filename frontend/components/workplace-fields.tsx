"use client";

import { AddressInput } from "@/components/address-input";
import { FieldError } from "@/components/field-error";
import { PersonBadge } from "@/components/person-badge";
import { Chip } from "@/components/poi-types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TravelMode } from "@/lib/api";
import { peopleOf } from "@/lib/people";
import type { SearchErrors } from "@/lib/search-errors";
import type { Suggestion } from "@/lib/suggestions";
import { travelSettings, type SavedWorkplaces, type TravelSettings } from "@/lib/sync";
import { cn } from "@/lib/utils";
import { Bike, Bus, Car, Check, ChevronDown, Footprints } from "lucide-react";
import { useId, useState } from "react";

const TRAVEL_MODES: { value: TravelMode; label: string; Icon: typeof Bus }[] = [
  { value: "transit", label: "Transports", Icon: Bus },
  { value: "walk", label: "Marche", Icon: Footprints },
  { value: "bicycle", label: "Vélo", Icon: Bike },
  { value: "drive", label: "Voiture", Icon: Car },
];

type FieldsProps = {
  value: SavedWorkplaces;
  errors: SearchErrors;
};

// For the field to be read with what is wrong, and found by `focusFirstError`.
const wrong = (id: string, error: string | undefined) =>
  error ? { "aria-invalid": true, "aria-describedby": id, "data-wrong": true } : {};

export function focusFirstError(form: HTMLFormElement | null) {
  form?.querySelector<HTMLElement>("[data-wrong]")?.focus();
}

export type ChosenAddresses = [Suggestion | null, Suggestion | null];

type PeopleFieldsProps = FieldsProps & {
  chosen: ChosenAddresses;
  onChange: (value: SavedWorkplaces, chosen: ChosenAddresses) => void;
  // Addresses as understood by the geocoder, once known.
  resolved?: [string | null, string | null];
  isFirstNameRequired?: boolean;
};

export function PeopleFields({
  value,
  errors,
  chosen,
  onChange,
  resolved = [null, null],
  isFirstNameRequired = false,
}: PeopleFieldsProps) {
  const people = peopleOf(value);
  return ([0, 1] as const).map((i) => {
    const n = (i + 1) as 1 | 2;
    const required = isFirstNameRequired && i === 0;
    const nameError = n === 1 ? errors.name1 : undefined;
    const addressError = errors[`address${n}`];
    return (
      <div
        key={n}
        className={cn(
          "flex flex-col gap-3 rounded-xl border-2 p-3",
          i === 0 ? "border-person1" : "border-person2"
        )}
      >
        <div className="flex items-start gap-3">
          <PersonBadge person={people[i]} index={i} className="mt-7 size-9 text-base" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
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
              onChange={(e) => onChange({ ...value, [`name${n}`]: e.target.value }, chosen)}
              autoComplete={i === 0 ? "given-name" : "off"}
              maxLength={40}
              required={required}
              {...wrong(`name${n}-error`, nameError)}
            />
            <FieldError id={`name${n}-error`}>{nameError}</FieldError>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`address${n}`}>
            <span>
              Lieu de travail<span className="sr-only"> {n}</span>
            </span>
          </Label>
          <AddressInput
            id={`address${n}`}
            value={value[`address${n}`]}
            onChange={(address, suggestion) =>
              onChange(
                { ...value, [`address${n}`]: address },
                i === 0 ? [suggestion, chosen[1]] : [chosen[0], suggestion]
              )
            }
            isChosen={chosen[i] !== null}
            placeholder="Numéro, rue et ville"
            required
            {...wrong(`address${n}-error`, addressError)}
          />
          <FieldError id={`address${n}-error`}>{addressError}</FieldError>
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

const USUAL_DURATIONS = ["20", "30", "45"];

type DurationProps = {
  id: string;
  value: string;
  onChange: (minutes: string) => void;
  error?: string;
};

function Duration({ id, value, onChange, error }: DurationProps) {
  const [isOther, setIsOther] = useState(!USUAL_DURATIONS.includes(value));
  const option = (label: string, checked: boolean, choose: () => void) => (
    <label
      key={label}
      // Positioned, so that focusing a hidden button does not scroll the page.
      className={cn(
        "relative flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-input bg-card px-1 text-[15px] font-semibold transition-colors duration-150 motion-reduce:transition-none",
        "hover:bg-muted has-checked:border-foreground has-checked:bg-muted has-checked:ring-1 has-checked:ring-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
      )}
    >
      <input type="radio" name={id} checked={checked} onChange={choose} className="sr-only" />
      {label}
    </label>
  );
  return (
    <div className="flex flex-col gap-2">
      <p id={`${id}-label`} className="text-sm leading-none font-medium">
        Au plus, porte à porte
      </p>
      <div role="radiogroup" aria-labelledby={`${id}-label`} className="grid grid-cols-4 gap-2">
        {USUAL_DURATIONS.map((minutes) =>
          option(`${minutes} min`, !isOther && value === minutes, () => {
            setIsOther(false);
            onChange(minutes);
          })
        )}
        {option("Autre", isOther, () => setIsOther(true))}
      </div>
      {isOther && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <Label htmlFor={id}>Durée, en minutes</Label>
          <Input
            id={id}
            inputMode="numeric"
            value={value}
            onChange={(e) => onChange(e.target.value.trim())}
            autoComplete="off"
            className="w-38"
            {...wrong(`${id}-error`, error)}
          />
        </div>
      )}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

type TravelSettingsFieldsProps = {
  n: 1 | 2;
  // Whose they are, when they are not the same for both.
  title?: string;
  value: TravelSettings;
  onChange: (value: TravelSettings) => void;
  errors: SearchErrors;
};

function TravelSettingsFields({ n, title, value, onChange, errors }: TravelSettingsFieldsProps) {
  const id = useId();
  const [minutesError, modesError, arrivalError] = [
    errors[`minutes${n}`],
    errors[`modes${n}`],
    errors[`arrival${n}`],
  ];

  function toggleMode(mode: TravelMode) {
    const modes = value.modes.includes(mode)
      ? value.modes.filter((m) => m !== mode)
      : [...value.modes, mode];
    onChange({ ...value, modes });
  }

  return (
    <div role={title ? "group" : undefined} aria-label={title} className="flex min-w-0 flex-col gap-5">
      {title && (
        <p aria-hidden className="-mb-1 font-heading text-lg leading-tight font-bold">
          {title}
        </p>
      )}
      <Duration
        id={`minutes${n}`}
        value={value.minutes}
        onChange={(minutes) => onChange({ ...value, minutes })}
        error={minutesError}
      />
      <div className="flex flex-col gap-2">
        <p id={`${id}-modes`} className="text-sm leading-none font-medium">
          Moyens de transport
        </p>
        <div role="group" aria-labelledby={`${id}-modes`} className="grid grid-cols-2 gap-2">
          {TRAVEL_MODES.map(({ value: mode, label, Icon }, i) => (
            <Chip
              key={mode}
              aria-pressed={value.modes.includes(mode)}
              onClick={() => toggleMode(mode)}
              data-wrong={(modesError && i === 0) || undefined}
              className="min-h-12 justify-center text-[15px] text-foreground aria-[pressed=false]:border-input"
            >
              <Icon aria-hidden className="size-4.5" />
              {label}
            </Chip>
          ))}
        </div>
        <FieldError>{modesError}</FieldError>
      </div>
      {value.modes.includes("transit") && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={`arrival${n}`}>Arriver au travail à</Label>
            <Input
              id={`arrival${n}`}
              type="time"
              value={value.arriveAt}
              onChange={(e) => onChange({ ...value, arriveAt: e.target.value })}
              className="w-38"
              {...wrong(`arrival${n}-error`, arrivalError)}
            />
          </div>
          <FieldError id={`arrival${n}-error`}>{arrivalError}</FieldError>
        </div>
      )}
    </div>
  );
}

type TravelFieldsProps = FieldsProps & { onChange: (value: SavedWorkplaces) => void };

export function TravelFields({ value, onChange, errors }: TravelFieldsProps) {
  const people = peopleOf(value);
  const [settings1] = travelSettings(value);
  const { settings2 } = value;
  const title = (i: 0 | 1) =>
    value[i === 0 ? "name1" : "name2"]?.trim()
      ? `Trajet de ${people[i].label}`
      : `Trajet vers ${people[i].inSentence}`;

  return (
    <>
      <TravelSettingsFields
        n={1}
        title={settings2 && title(0)}
        value={settings1}
        onChange={(settings) => onChange({ ...value, ...settings })}
        errors={errors}
      />
      {settings2 && (
        <div className="border-t border-border pt-5">
          <TravelSettingsFields
            n={2}
            title={title(1)}
            value={settings2}
            onChange={(settings) => onChange({ ...value, settings2: settings })}
            errors={errors}
          />
        </div>
      )}
      <button
        type="button"
        onClick={() => onChange({ ...value, settings2: settings2 ? undefined : settings1 })}
        className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 border-y border-border text-left text-[15px] font-semibold text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {settings2 ? "Mêmes réglages pour vous deux" : "Réglages différents pour chacun"}
        <ChevronDown
          aria-hidden
          className={cn("size-5 shrink-0 text-muted-foreground", settings2 && "rotate-180")}
        />
      </button>
    </>
  );
}
