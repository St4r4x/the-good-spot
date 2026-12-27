"use client";

import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  focusFirstError,
  PeopleFields,
  TravelFields,
  type ChosenAddresses,
} from "@/components/workplace-fields";
import { peopleErrors, travelErrors, type SearchErrors } from "@/lib/search-errors";
import type { SavedWorkplaces } from "@/lib/sync";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

type WorkplaceFormProps = {
  // Resolves to what went wrong, if anything.
  onSubmit: (workplaces: SavedWorkplaces) => Promise<string | null>;
  onCancel: () => void;
  // While another zone is being computed.
  isBusy: boolean;
  resolved: [string | null, string | null];
  initialWorkplaces: SavedWorkplaces;
};

const NO_ERRORS: SearchErrors = {};

// The form is taller than the screen on mobile. Defined once, so that it only runs when the
// message appears.
function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: "nearest" });
}

export function WorkplaceForm({
  onSubmit,
  onCancel,
  isBusy,
  resolved,
  initialWorkplaces,
}: WorkplaceFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(initialWorkplaces);
  const [chosen, setChosen] = useState<ChosenAddresses>([null, null]);
  // Not while they are still filling it.
  const [isChecked, setIsChecked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const known = { ...peopleErrors(value, false), ...travelErrors(value) };
  const errors = isChecked ? known : NO_ERRORS;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    setProblem(null);
    if (Object.keys(known).length) {
      flushSync(() => setIsChecked(true));
      focusFirstError(formRef.current);
      return;
    }
    setProblem(await onSubmit(value));
  }

  // What was understood of an address is no longer about the one being typed.
  const resolvedAs = (n: 1 | 2) =>
    value[`address${n}`] === initialWorkplaces[`address${n}`] ? resolved[n - 1] : null;

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-4">
      <PeopleFields
        value={value}
        chosen={chosen}
        onChange={(next, addresses) => {
          setValue(next);
          setChosen(addresses);
        }}
        errors={errors}
        resolved={[resolvedAs(1), resolvedAs(2)]}
      />
      <TravelFields value={value} onChange={setValue} errors={errors} />
      <p className="text-xs text-muted-foreground">
        En transports : trajets d&apos;un mardi ordinaire, d&apos;après les horaires officiels.
      </p>
      {problem && (
        <div ref={scrollIntoView}>
          <FieldError>{problem}</FieldError>
        </div>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" className="flex-1" disabled={isBusy}>
          {isBusy && <Spinner />}
          {isBusy ? "Calcul…" : "Calculer la zone"}
        </Button>
      </div>
    </form>
  );
}
