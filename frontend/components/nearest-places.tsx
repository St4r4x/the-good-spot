import type { Poi } from "@/lib/api";
import { nearestLabel, POI_GROUP_ICONS, poiLabel, type NearestPlace } from "@/lib/pois";

type NearestPlacesProps = {
  places: NearestPlace[];
  detailed: boolean;
  onShow: (poi: Poi) => void;
};

// Around a housing, the nearest place of each type picked on the map.
export function NearestPlaces({ places, detailed, onShow }: NearestPlacesProps) {
  if (places.length === 0) return null;
  if (!detailed) {
    return (
      <ul
        aria-label="Lieux les plus proches"
        className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
      >
        {places.map((place) => {
          const Icon = POI_GROUP_ICONS[place.group];
          return (
            <li key={place.group} className="flex items-start gap-1">
              <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
              {nearestLabel(place)}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div className="pt-1 text-xs text-muted-foreground">
      <h3 className="font-semibold text-foreground">Le plus proche, à vol d&apos;oiseau</h3>
      <ul>
        {places.map((place) => {
          const { group, poi } = place;
          const Icon = POI_GROUP_ICONS[group];
          return (
            <li key={group} className="flex items-center gap-1.5">
              <Icon aria-hidden className="size-3.5 shrink-0" />
              {poi ? (
                <button
                  type="button"
                  onClick={() => onShow(poi)}
                  title="Voir sur la carte"
                  className="min-h-11 min-w-0 cursor-pointer py-1 text-left font-semibold text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 md:min-h-7"
                >
                  {nearestLabel(place)}
                  {poi.name && ` : ${poiLabel(poi)}`}
                </button>
              ) : (
                <span className="py-1">{nearestLabel(place)}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
