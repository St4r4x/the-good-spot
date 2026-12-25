"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";

type HousingFormProps = {
  onSubmit: (address: string) => Promise<boolean>;
  isLoading: boolean;
};

export function HousingForm({ onSubmit, isLoading }: HousingFormProps) {
  const [address, setAddress] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Keep the address on failure so it can be corrected.
    if (await onSubmit(address)) setAddress("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 px-4 pt-3 pb-4">
      <Label htmlFor="housing" className="font-semibold">
        Tester un logement
      </Label>
      <div className="flex gap-2">
        <Input
          id="housing"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Adresse de l'annonce"
          autoComplete="off"
          required
        />
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "Test…" : "Tester"}
        </Button>
      </div>
    </form>
  );
}
