import { PlaceRow } from "@/components/place-row";
import type { Poi } from "@/lib/api";
import { nearestLabel, POI_GROUP_ICONS, POI_GROUP_LABELS, poiLabel, type NearestPlace } from "@/lib/pois";

type NearestPlacesProps = {
  places: NearestPlace[];
  onShow: (poi: Poi) => void;
};

// Around a housing, the nearest place of each chosen type.
export function NearestPlaces({ places, onShow }: NearestPlacesProps) {
  return (
    <ul aria-label="Lieux les plus proches" className="mt-2">
      {places.map((place) => {
        const { group, poi, meters } = place;
        const Icon = POI_GROUP_ICONS[group];
        return (
          <li key={group} className="border-t border-border py-1 first:border-t-0">
            {poi ? (
              <PlaceRow
                Icon={Icon}
                type={POI_GROUP_LABELS[group]}
                name={poi.name && poiLabel(poi)}
                meters={meters}
                onShow={() => onShow(poi)}
              />
            ) : (
              <p className="flex min-h-13 items-center gap-3 text-[15px] text-muted-foreground">
                <Icon aria-hidden className="size-5 shrink-0" />
                {nearestLabel(place)}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
