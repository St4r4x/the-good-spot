import { distanceLabel } from "@/lib/pois";
import { MapPin, type LucideIcon } from "lucide-react";

type PlaceRowProps = {
  Icon?: LucideIcon;
  // What kind of place it is, unless that is already said above.
  type?: string;
  name: string | null;
  meters: number;
  onShow: () => void;
};

// A place around a housing. The whole row shows it on the map.
export function PlaceRow({ Icon, type, name, meters, onShow }: PlaceRowProps) {
  const distance = distanceLabel(meters);
  const label = type ? `${type} à ${distance}` : distance;
  return (
    <button
      type="button"
      onClick={onShow}
      aria-label={name ? `${label} : ${name}` : label}
      title="Voir sur la carte"
      className="-mx-2 flex min-h-13 w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none"
    >
      {Icon && <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />}
      <span className="flex min-w-0 flex-1 flex-col">
        {name && type && <span className="text-[13px] leading-snug text-muted-foreground">{type}</span>}
        <span className="text-[15px] leading-snug font-semibold">{name ?? type}</span>
      </span>
      <b className="shrink-0 text-[15px] tabular-nums">{distance}</b>
      <MapPin aria-hidden className="size-4.5 shrink-0 text-primary" />
    </button>
  );
}
