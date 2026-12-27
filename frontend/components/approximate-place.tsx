"use client";

import type { OnRecompute } from "@/components/recompute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { HousingMarker } from "@/lib/housing";
import { useFocus } from "@/lib/use-focus";
import { useId, useState } from "react";

type AddressFormProps = Omit<ApproximatePlaceProps, "canLocate"> & { onCancel: () => void };

function AddressForm({ housing, onRecompute, onCancel }: AddressFormProps) {
  const id = useId();
  const ref = useFocus<HTMLInputElement>(true);
  const [address, setAddress] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsBusy(true);
    // Once it is known, none of this is shown any more.
    setError(await onRecompute(housing, address.trim()));
    setIsBusy(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 py-2">
      <Label htmlFor={id}>Adresse exacte</Label>
      <Input
        ref={ref}
        id={id}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="Numéro, rue et ville"
        autoComplete="off"
        required
      />
      <div className="flex gap-2">
        <Button type="submit" variant="outline" disabled={isBusy}>
          {isBusy ? "Calcul…" : "Recalculer"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

type ApproximatePlaceProps = {
  housing: HousingMarker;
  // Not before the workplaces are placed: the trips come with the address.
  canLocate: boolean;
  onRecompute: OnRecompute;
};

// How far the housing can be from the address its listing led to, and how to give the right one.
export function ApproximatePlace({ housing, canLocate, onRecompute }: ApproximatePlaceProps) {
  const [step, setStep] = useState<"told" | "asked" | "canceled">("told");
  const buttonRef = useFocus<HTMLButtonElement>(step === "canceled");
  if (step === "asked") {
    return <AddressForm {...{ housing, onRecompute }} onCancel={() => setStep("canceled")} />;
  }
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 text-[15px]">
      <p>Lieu donné à {housing.locationMeters}&nbsp;m près</p>
      {canLocate && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setStep("asked")}
          className="-mr-2 min-h-11 cursor-pointer rounded-lg px-2 font-semibold text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Préciser
        </button>
      )}
    </div>
  );
}
