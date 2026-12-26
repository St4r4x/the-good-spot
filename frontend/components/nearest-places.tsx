import type { Poi } from "@/lib/api";
import { nearestLabel, POI_GROUP_ICONS, poiLabel, type NearestPlace } from "@/lib/pois";

type NearestPlacesProps = {
  places: NearestPlace[];
  onShow: (poi: Poi) => void;
};

// Around a housing, the nearest place of each chosen type.
export function NearestPlaces({ places, onShow }: NearestPlacesProps) {
  return (
    <ul aria-label="Lieux les plus proches" className="text-sm">
      {places.map((place) => {
        const { group, poi } = place;
        const Icon = POI_GROUP_ICONS[group];
        return (
          <li key={group} className="flex min-h-11 items-center gap-2.5 md:min-h-9">
            <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            {poi ? (
              <button
                type="button"
                onClick={() => onShow(poi)}
                title="Voir sur la carte"
                className="min-h-11 min-w-0 cursor-pointer rounded-lg py-1 text-left font-semibold text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:min-h-9"
              >
                {nearestLabel(place)}
                {poi.name && ` : ${poiLabel(poi)}`}
              </button>
            ) : (
              nearestLabel(place)
            )}
          </li>
        );
      })}
    </ul>
  );
}
