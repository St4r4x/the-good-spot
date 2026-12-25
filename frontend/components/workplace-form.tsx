"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TravelMode } from "@/lib/api";
import type { SavedWorkplaces, TravelSettings } from "@/lib/sync";
import { cn } from "@/lib/utils";
import { Bike, Bus, Car, Check, Footprints } from "lucide-react";
import { useState, type ReactNode } from "react";

const TRAVEL_MODES: { value: TravelMode; label: string; Icon: typeof Bus }[] = [
  { value: "transit", label: "Transports", Icon: Bus },
  { value: "walk", label: "Marche", Icon: Footprints },
  { value: "bicycle", label: "Vélo", Icon: Bike },
  { value: "drive", label: "Voiture", Icon: Car },
];

const DEFAULT_INITIAL_WORKPLACES: SavedWorkplaces = {
  address1: "",
  address2: "",
  minutes: "30",
  modes: ["transit"],
};

type TravelSettingsFieldsProps = {
  id: string;
  title: string;
  minutesLabel: ReactNode;
  value: TravelSettings;
  onChange: (value: TravelSettings) => void;
};

function TravelSettingsFields({
  id,
  title,
  minutesLabel,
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
      <legend className="mb-1.5 text-sm leading-none font-medium">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {TRAVEL_MODES.map(({ value: mode, label, Icon }) => {
          const selected = value.modes.includes(mode);
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleMode(mode)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                selected
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-muted"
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
    </fieldset>
  );
}

type WorkplaceFormProps = {
  onSubmit: (workplaces: SavedWorkplaces) => void;
  isLoading: boolean;
  resolved1: string | null;
  resolved2: string | null;
  error: string | null;
  initialWorkplaces?: SavedWorkplaces;
};

export function WorkplaceForm({
  onSubmit,
  isLoading,
  resolved1,
  resolved2,
  error,
  initialWorkplaces = DEFAULT_INITIAL_WORKPLACES,
}: WorkplaceFormProps) {
  const [address1, setAddress1] = useState(initialWorkplaces.address1);
  const [address2, setAddress2] = useState(initialWorkplaces.address2);
  const [settings1, setSettings1] = useState<TravelSettings>({
    minutes: initialWorkplaces.minutes,
    modes: initialWorkplaces.modes,
  });
  // Undefined while both workplaces share the same settings.
  const [settings2, setSettings2] = useState(initialWorkplaces.settings2);
  const isMissingMode = settings1.modes.length === 0 || settings2?.modes.length === 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isMissingMode) return;
    onSubmit({ address1, address2, ...settings1, ...(settings2 && { settings2 }) });
  }

  const resolvedFor = (resolved: string | null) =>
    resolved && (
      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <Check aria-hidden className="size-3 shrink-0 text-primary" />
        {resolved}
      </p>
    );

  const maxLabel = (workplace: 1 | 2) => (
    <span>
      Max<span className="sr-only"> vers le lieu {workplace}, en minutes</span>
    </span>
  );

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 px-4 pb-4">
      <h2 className="text-sm font-semibold text-foreground">1 · Vos lieux de travail</h2>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="address1">Lieu de travail 1</Label>
        <Input
          id="address1"
          value={address1}
          onChange={(e) => setAddress1(e.target.value)}
          placeholder="Adresse du 1er lieu de travail"
          required
        />
        {resolvedFor(resolved1)}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="address2">Lieu de travail 2</Label>
        <Input
          id="address2"
          value={address2}
          onChange={(e) => setAddress2(e.target.value)}
          placeholder="Adresse du 2e lieu de travail"
          required
        />
        {resolvedFor(resolved2)}
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-foreground md:min-h-8">
        <input
          type="checkbox"
          checked={settings2 !== undefined}
          onChange={(e) => setSettings2(e.target.checked ? settings1 : undefined)}
          className="size-4 cursor-pointer accent-primary"
        />
        Réglages différents pour chacun
      </label>
      <TravelSettingsFields
        id="minutes"
        title={settings2 ? "Trajet vers le lieu 1" : "Moyens de transport"}
        minutesLabel={settings2 ? maxLabel(1) : "Temps de trajet max"}
        value={settings1}
        onChange={setSettings1}
      />
      {settings2 && (
        <div className="mt-2">
          <TravelSettingsFields
            id="minutes2"
            title="Trajet vers le lieu 2"
            minutesLabel={maxLabel(2)}
            value={settings2}
            onChange={setSettings2}
          />
        </div>
      )}
      <Button type="submit" className="w-full" disabled={isLoading || isMissingMode}>
        {isLoading && (
          <span
            aria-hidden
            className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
          />
        )}
        {isLoading ? "Calcul…" : "Calculer la zone"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
