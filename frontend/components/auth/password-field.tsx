"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  // A new password shows its rule and lets password managers suggest one.
  isNew: boolean;
};

export function PasswordField({ id, label, value, onChange, isNew }: PasswordFieldProps) {
  const [isShown, setIsShown] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={isShown ? "text" : "password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          minLength={6}
          aria-describedby={isNew ? `${id}-rule` : undefined}
          required
          className="pr-12"
        />
        <button
          type="button"
          onClick={() => setIsShown((shown) => !shown)}
          aria-label={isShown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {isShown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        </button>
      </div>
      {isNew && (
        <p id={`${id}-rule`} className="text-xs text-muted-foreground">
          6 caractères minimum
        </p>
      )}
    </div>
  );
}
