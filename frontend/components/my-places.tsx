"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_MY_PLACES, MAX_PLACE_NAME_LENGTH, type MyPlace } from "@/lib/my-places";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

const ICON_BUTTON =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none";

type PlaceFormProps = {
  // Null for a new one.
  place: MyPlace | null;
  onSubmit: (name: string, address: string) => Promise<string | null>;
  onCancel: () => void;
};

function PlaceForm({ place, onSubmit, onCancel }: PlaceFormProps) {
  const id = useId();
  const [name, setName] = useState(place?.name ?? "");
  const [address, setAddress] = useState(place?.address ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setError(await onSubmit(name.trim(), address.trim()));
    setIsSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`} className="font-semibold">
          Nom
        </Label>
        <Input
          id={`${id}-name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Notre piscine"
          maxLength={MAX_PLACE_NAME_LENGTH}
          // A space alone is not a name.
          pattern=".*\S.*"
          autoComplete="off"
          autoFocus
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-address`} className="font-semibold">
          Adresse
        </Label>
        <Input
          id={`${id}-address`}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Numéro, rue et ville"
          pattern=".*\S.*"
          autoComplete="off"
          required
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="outline" disabled={isSaving}>
          {isSaving ? "Enregistrement…" : place ? "Enregistrer" : "Ajouter ce lieu"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} className="text-muted-foreground">
          Annuler
        </Button>
      </div>
    </form>
  );
}

export const MY_PLACES_HINT =
  "Un club, une crèche, des proches : chaque logement donne le temps pour y aller.";

export type MyPlacesProps = {
  // What to say of a place besides its address.
  describe?: (place: MyPlace) => ReactNode;
  // Null when they could not be loaded.
  places: MyPlace[] | null;
  error: string | null;
  // The place in the form, "new", or null when the form is closed.
  editing: string | null;
  onEditingChange: (editing: string | null) => void;
  // Resolves to what went wrong, if anything.
  onSave: (name: string, address: string, place: MyPlace | null) => Promise<string | null>;
  onRemove: (place: MyPlace) => void;
};

export function MyPlaces({
  describe,
  places,
  error,
  editing,
  onEditingChange,
  onSave,
  onRemove,
}: MyPlacesProps) {
  const alert = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
  if (!places) return alert;

  const form = (place: MyPlace | null) => (
    <PlaceForm
      key={place?.id ?? "new"}
      place={place}
      onSubmit={(name, address) => onSave(name, address, place)}
      onCancel={() => onEditingChange(null)}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      {places.length > 0 && (
        <ul className="flex flex-col gap-1">
          {places.map((place) => (
            <li key={place.id}>
              {editing === place.id ? (
                form(place)
              ) : (
                <div className="-mr-2 flex items-center">
                  <Star aria-hidden className="mr-2 size-4 shrink-0" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-semibold">{place.name}</span>
                    {describe && <span className="block">{describe(place)}</span>}
                    <span title={place.address} className="block truncate text-muted-foreground">
                      {place.address}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditingChange(place.id)}
                    aria-label={`Modifier ${place.name}`}
                    className={ICON_BUTTON}
                  >
                    <Pencil aria-hidden className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(place)}
                    aria-label={`Supprimer ${place.name}`}
                    className={ICON_BUTTON}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {alert}
      {editing === "new" ? (
        form(null)
      ) : editing ? null : places.length >= MAX_MY_PLACES ? (
        <p className="text-sm text-muted-foreground">{MAX_MY_PLACES} lieux au maximum.</p>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => onEditingChange("new")}
          className="self-start"
        >
          <Plus aria-hidden />
          Ajouter un lieu
        </Button>
      )}
    </div>
  );
}
