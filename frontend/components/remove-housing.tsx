"use client";

import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { useFocus } from "@/lib/use-focus";
import { Trash2 } from "lucide-react";
import { useId, useState } from "react";

// Resolves to false when it is still in the database.
export type OnRemove = () => Promise<boolean>;

type ConfirmProps = { onRemove: OnRemove; onKeep: () => void };

function Confirm({ onRemove, onKeep }: ConfirmProps) {
  const id = useId();
  const keepRef = useFocus<HTMLButtonElement>(true);
  const [isBusy, setIsBusy] = useState(false);
  const [isKept, setIsKept] = useState(false);

  async function handleRemove() {
    setIsKept(false);
    setIsBusy(true);
    // Once it is gone, none of this is shown any more.
    if (await onRemove()) return;
    setIsBusy(false);
    setIsKept(true);
  }

  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-3 px-5 py-4">
      <p id={id}>
        <span className="block font-bold">Supprimer ce logement ?</span>
        <span className="text-[15px] text-muted-foreground">
          Son prix, son lien et vos notes seront perdus.
        </span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Button ref={keepRef} type="button" variant="outline" onClick={onKeep}>
          Garder
        </Button>
        <Button type="button" variant="destructive" onClick={handleRemove} disabled={isBusy}>
          {isBusy ? "Suppression…" : "Supprimer"}
        </Button>
      </div>
      <FieldError>
        {isKept ? "Ce logement n'a pas pu être supprimé. Réessayez." : null}
      </FieldError>
    </div>
  );
}

// At the end of the sheet. There is no way back, so it asks before.
export function RemoveHousing({ onRemove }: { onRemove: OnRemove }) {
  const [step, setStep] = useState<"offered" | "asked" | "kept">("offered");
  const buttonRef = useFocus<HTMLButtonElement>(step === "kept");
  return (
    <div className="border-b border-border md:border-t md:border-b-0">
      {step === "asked" ? (
        <Confirm onRemove={onRemove} onKeep={() => setStep("kept")} />
      ) : (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setStep("asked")}
          className="flex min-h-13 w-full cursor-pointer items-center gap-3.5 px-5 text-left text-[15px] font-semibold text-destructive outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          <Trash2 aria-hidden className="size-5.5 shrink-0" />
          Supprimer ce logement
        </button>
      )}
    </div>
  );
}
