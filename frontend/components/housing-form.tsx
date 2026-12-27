"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFocus } from "@/lib/use-focus";
import { useState } from "react";

type HousingFormProps = {
  // Resolves to what went wrong, if anything.
  onSubmit: (address: string) => Promise<string | null>;
  // When it is all there is on the page.
  takesFocus: boolean;
};

export function HousingForm({ onSubmit, takesFocus }: HousingFormProps) {
  const inputRef = useFocus<HTMLInputElement>(takesFocus);
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsTesting(true);
    const problem = await onSubmit(address);
    setIsTesting(false);
    setError(problem);
    // Keep the address on failure so it can be corrected.
    if (!problem) setAddress("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Label htmlFor="housing" className="font-semibold">
        Adresse de l&apos;annonce
      </Label>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id="housing"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Numéro, rue et ville"
          autoComplete="off"
          required
        />
        <Button type="submit" disabled={isTesting}>
          {isTesting ? "Test…" : "Tester"}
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
