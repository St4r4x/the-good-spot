import L from "leaflet";
import { escapeHtml } from "@/lib/html";
import { MAP_COLORS } from "@/lib/map-colors";
import { attributionHtml, MAP_SOURCES } from "@/lib/map-sources";
import type { Person } from "@/lib/people";

export const DEFAULT_CENTER: L.LatLngTuple = [48.8566, 2.3522];

type MapSource = Parameters<typeof attributionHtml>[0];

// `others` is where the rest of what is drawn comes from.
export function addStreets(map: L.Map, others: MapSource[] = []): void {
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: [MAP_SOURCES.osm, ...others].map(attributionHtml).join(", "),
  }).addTo(map);
}

export function workplaceMarker(
  { lat, lon }: { lat: number; lon: number },
  person: Person,
  index: 0 | 1
): L.Marker {
  const color = index === 0 ? MAP_COLORS.zone1 : MAP_COLORS.zone2;
  return L.marker([lat, lon], {
    icon: L.divIcon({
      className: "workplace-marker",
      html:
        `<div><span aria-hidden="true" style="background:${color}">${escapeHtml(person.initial)}</span>` +
        `${escapeHtml(person.label)}</div>`,
      iconSize: [0, 0],
    }),
    interactive: false,
    keyboard: false,
    // Above the places.
    zIndexOffset: 800,
  });
}
