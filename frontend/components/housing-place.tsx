"use client";

import { PlacePicker, type PlacingProps } from "@/components/place-picker";
import type { OnRecompute } from "@/components/recompute";
import { ADDRESS_PARTS } from "@/lib/address";
import { isTownOnly, splitHome, type HousingMarker } from "@/lib/housing";
import { goUp } from "@/lib/view";

type HousingPlaceProps = PlacingProps & { housing: HousingMarker; onRecompute: OnRecompute };

const LABELS = {
  near: "C'est par ici",
  exact: "C'est cette adresse",
  town: "Laisser au centre",
  busy: "Calcul…",
};

// Asked once more is known about a housing that was tested from a rough place.
export function HousingPlace({ housing, onRecompute, ...placing }: HousingPlaceProps) {
  const { id, resolvedAddress: address, lat, lon, locationMeters: meters } = housing;
  const [, , postcode, town] = address.match(ADDRESS_PARTS) ?? [];
  const start = isTownOnly(housing) ? null : { address, lat, lon, townCode: null, meters };
  return (
    <PlacePicker
      {...placing}
      parent={{ space: "homes", home: id }}
      parentLabel={splitHome(housing).street}
      title="Où est-il exactement ?"
      town={town ? { name: town.trim(), postcode } : null}
      start={start}
      labels={LABELS}
      onPick={async (place) => {
        // Nothing to compute again. The centre of a town always has the same address.
        if (place.address !== address || place.meters !== meters) return onRecompute(housing, place);
        await goUp();
        return null;
      }}
    >
      Tapez l&apos;adresse si vous l&apos;avez, ou zoomez sur l&apos;immeuble.
    </PlacePicker>
  );
}
