import { nearestLabel, POI_GROUP_ICONS, poiLabel, type NearestPlace } from "@/lib/pois";

// Around a housing, the nearest place of each type picked on the map.
export function NearestPlaces({ places, detailed }: { places: NearestPlace[]; detailed: boolean }) {
  if (places.length === 0) return null;
  const items = places.map((place) => {
    const Icon = POI_GROUP_ICONS[place.group];
    return (
      <li key={place.group} className="flex items-start gap-1">
        <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
        <span>
          {nearestLabel(place)}
          {detailed && place.poi?.name && ` : ${poiLabel(place.poi)}`}
        </span>
      </li>
    );
  });
  if (!detailed) {
    return (
      <ul
        aria-label="Lieux les plus proches"
        className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
      >
        {items}
      </ul>
    );
  }
  return (
    <div className="pt-1 text-xs text-muted-foreground">
      <h3 className="font-semibold text-foreground">Le plus proche, à vol d&apos;oiseau</h3>
      <ul className="mt-1 flex flex-col gap-1">{items}</ul>
    </div>
  );
}
