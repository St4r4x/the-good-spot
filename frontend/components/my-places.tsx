"use client";

import { AddressInput } from "@/components/address-input";
import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { searchMyPlaces } from "@/lib/my-place-search";
import { MAX_MY_PLACES, MAX_PLACE_NAME_LENGTH, type MyPlace, type MyPlaceDraft } from "@/lib/my-places";
import { addressProblem, type Suggestion } from "@/lib/suggestions";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

const ICON_BUTTON =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none";

type PlaceFormProps = {
  // Null for a new one.
  place: MyPlace | null;
  near: MyPlacesProps["near"];
  onSubmit: (draft: MyPlaceDraft) => Promise<string | null>;
  onCancel: () => void;
};

const NOTHING = "Rien de ce nom. Essayez un autre mot, ou tapez l'adresse avec son code postal.";
const NO_ANSWER = "La recherche ne répond pas. Tapez l'adresse avec son code postal.";

function PlaceForm({ place, near, onSubmit, onCancel }: PlaceFormProps) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [address, setAddress] = useState(place?.address ?? "");
  // Null once it is typed.
  const former = place && { lat: place.lat, lon: place.lon };
  const [at, setAt] = useState(former);
  const [name, setName] = useState(place?.name ?? "");
  // Otherwise it goes with the place that is chosen.
  const [isOwnName, setIsOwnName] = useState(place !== null);
  const [hasNoAnswer, setHasNoAnswer] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function ask(query: string): Promise<Suggestion[]> {
    try {
      const found = await searchMyPlaces(query, near);
      setHasNoAnswer(false);
      return found;
    } catch {
      setHasNoAnswer(true);
      return [];
    }
  }

  function handleAddress(text: string, chosen: Suggestion | null) {
    setAddress(text);
    if (chosen) setAt({ lat: chosen.lat, lon: chosen.lon });
    else setAt(text === place?.address ? former : null);
    setAddressError(null);
    if (!chosen) return;
    const label = isOwnName ? name : (chosen.label ?? "");
    setName(label);
    // What is left to do. It also puts away the keyboard of a phone, which covers the button.
    (label.trim() ? submitRef : nameRef).current!.focus();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    const problem = at ? null : await addressProblem(address);
    setAddressError(problem);
    if (problem) document.getElementById(`${id}-address`)?.focus();
    else setError(await onSubmit({ name: name.trim(), address: address.trim(), at }));
    setIsSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-address`} className="font-semibold">
          Lieu ou adresse
        </Label>
        <AddressInput
          id={`${id}-address`}
          value={address}
          onChange={handleAddress}
          isChosen={at !== null}
          ask={ask}
          nothing={hasNoAnswer ? NO_ANSWER : NOTHING}
          takesFirst
          placeholder="Un club, une crèche, une rue…"
          autoFocus={!place}
          required
          aria-invalid={addressError !== null}
          aria-describedby={addressError ? `${id}-address-error` : undefined}
        />
        <FieldError id={`${id}-address-error`}>{addressError}</FieldError>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`} className="font-semibold">
          Nom
        </Label>
        <Input
          ref={nameRef}
          id={`${id}-name`}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setIsOwnName(e.target.value.trim() !== "");
          }}
          placeholder="Chez nos parents"
          maxLength={MAX_PLACE_NAME_LENGTH}
          // A space alone is not a name.
          pattern=".*\S.*"
          autoComplete="off"
          autoFocus={place !== null}
          required
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button ref={submitRef} type="submit" variant="outline" disabled={isSaving}>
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
  // Where the nearest ones are offered first. Null for Paris.
  near: { lat: number; lon: number } | null;
  // The place in the form, "new", or null when the form is closed.
  editing: string | null;
  onEditingChange: (editing: string | null) => void;
  // Resolves to what went wrong, if anything.
  onSave: (draft: MyPlaceDraft, place: MyPlace | null) => Promise<string | null>;
  onRemove: (place: MyPlace) => void;
};

export function MyPlaces({
  describe,
  places,
  error,
  near,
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
      near={near}
      onSubmit={(draft) => onSave(draft, place)}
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
