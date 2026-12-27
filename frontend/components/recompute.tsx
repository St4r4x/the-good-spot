"use client";

import type { HomePlace } from "@/lib/home-place";
import type { HousingMarker } from "@/lib/housing";
import { cn } from "@/lib/utils";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

// From another place when there is one. Resolves to what went wrong, if anything.
export type OnRecompute = (housing: HousingMarker, place?: HomePlace) => Promise<string | null>;

type RecomputeProps = {
  text: string;
  housing: HousingMarker;
  onRecompute: OnRecompute;
  className?: string;
};

// Asks for the trips of a housing again.
export function Recompute({ text, housing, onRecompute, className }: RecomputeProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    setIsBusy(true);
    setError(await onRecompute(housing));
    setIsBusy(false);
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isBusy}
        aria-label={`${text} : ${housing.resolvedAddress}`}
        className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg text-sm font-semibold text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-default disabled:opacity-50"
      >
        <RefreshCw
          aria-hidden
          className={cn("size-4", isBusy && "animate-spin motion-reduce:animate-none")}
        />
        {text}
      </button>
      {error && (
        <p role="alert" className="pb-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
