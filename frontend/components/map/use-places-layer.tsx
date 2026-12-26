import L from "leaflet";
import { useEffect, useRef, type RefObject } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Poi, PoiGroup } from "@/lib/api";
import { MAP_COLORS } from "@/lib/map-colors";
import { dotRadius, ICONS_ZOOM, placeLayout, type PlaceIcon } from "@/lib/place-layout";
import { POI_GROUP_ICONS, POI_GROUP_LABELS, poiLabel } from "@/lib/pois";

// Above the names of the stations (430), below the trips (440).
const PANE = "place-dots";
const Z_INDEX = "435";

// How far from its centre a dot can be touched.
const TOUCH_DISTANCE = 16;

// One icon per type, shared by its markers.
const svgs = new Map<PoiGroup, string>();

function svgOf(group: PoiGroup): string {
  const existing = svgs.get(group);
  if (existing) return existing;
  const Icon = POI_GROUP_ICONS[group];
  const svg = renderToStaticMarkup(<Icon size={15} aria-hidden />);
  svgs.set(group, svg);
  return svg;
}

type OnOpen = (poi: Poi, offset: [number, number]) => void;

function iconMarker({ poi, dx, dy }: PlaceIcon, onOpen: () => void): L.Marker {
  const marker = L.marker([poi.lat, poi.lon], {
    icon: L.divIcon({
      className: "poi-marker",
      html: svgOf(poi.group),
      iconSize: [26, 26],
      iconAnchor: [13 - dx, 13 - dy],
    }),
    title: poi.name ? `${POI_GROUP_LABELS[poi.group]} : ${poiLabel(poi)}` : POI_GROUP_LABELS[poi.group],
  });
  return marker.on("click", onOpen).on("keydown", ({ originalEvent }: L.LeafletKeyboardEvent) => {
    if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
    originalEvent.preventDefault();
    onOpen();
  });
}

// Draws the places of the chosen types. Returns how to open the dot that was touched,
// if any: dots lie under the rest of the map, which is touched first.
export function usePlacesLayer(
  mapRef: RefObject<L.Map | null>,
  places: Poi[],
  onOpen: OnOpen
): RefObject<(at: L.LatLng) => boolean> {
  const openDotRef = useRef<(at: L.LatLng) => boolean>(() => false);
  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current = onOpen;
  });

  useEffect(() => {
    const map = mapRef.current;
    if (!map || places.length === 0) return;
    const pane = map.getPane(PANE) ?? map.createPane(PANE);
    pane.style.zIndex = Z_INDEX;
    // Its canvas would keep the stations below from being touched.
    pane.style.pointerEvents = "none";
    const renderer = L.canvas({ pane: PANE });

    const group = L.layerGroup().addTo(map);
    // What is drawn, only around what is on the screen: a large zone has tens of
    // thousands of restaurants or stops.
    const drawn = new Map<Poi, L.Layer>();
    let zoom: number | null = null;
    let layout: ReturnType<typeof placeLayout> = { icons: [], dots: [] };
    let dotsInView: Poi[] = [];

    function refresh() {
      if (zoom !== map!.getZoom()) {
        zoom = map!.getZoom();
        layout = placeLayout(places, ({ lat, lon }) => map!.project([lat, lon], zoom!), zoom);
        group.clearLayers();
        drawn.clear();
      }
      const view = map!.getBounds().pad(0.2);
      const isInView = ({ lat, lon }: Poi) => view.contains([lat, lon]);
      const icons = layout.icons.filter(({ poi }) => isInView(poi));
      dotsInView = layout.dots.filter(isInView);

      const kept = new Set([...icons.map(({ poi }) => poi), ...dotsInView]);
      for (const [poi, layer] of drawn) {
        if (kept.has(poi)) continue;
        group.removeLayer(layer);
        drawn.delete(poi);
      }
      const draw = (poi: Poi, create: () => L.Layer) => {
        if (drawn.has(poi)) return;
        const layer = create();
        group.addLayer(layer);
        drawn.set(poi, layer);
      };
      const radius = dotRadius(zoom);
      for (const poi of dotsInView) {
        draw(poi, () =>
          L.circleMarker([poi.lat, poi.lon], {
            renderer,
            pane: PANE,
            interactive: false,
            radius,
            stroke: false,
            fillColor: MAP_COLORS.ink,
            fillOpacity: zoom! < ICONS_ZOOM ? 0.45 : 0.6,
          })
        );
      }
      for (const icon of icons) {
        draw(icon.poi, () =>
          iconMarker(icon, () => onOpenRef.current(icon.poi, [icon.dx, icon.dy]))
        );
      }
    }

    function dotAt(at: L.LatLng): Poi | null {
      // From far, they are too small to be aimed at.
      if (map!.getZoom() < ICONS_ZOOM) return null;
      const touched = map!.latLngToContainerPoint(at);
      let nearest: Poi | null = null;
      let distance = TOUCH_DISTANCE;
      for (const poi of dotsInView) {
        const away = touched.distanceTo(map!.latLngToContainerPoint([poi.lat, poi.lon]));
        if (away > distance) continue;
        nearest = poi;
        distance = away;
      }
      return nearest;
    }

    openDotRef.current = (at) => {
      const poi = dotAt(at);
      if (poi) onOpenRef.current(poi, [0, 0]);
      return poi !== null;
    };
    const point = ({ latlng }: L.LeafletMouseEvent) => {
      map.getContainer().style.cursor = dotAt(latlng) ? "pointer" : "";
    };

    refresh();
    map.on("moveend", refresh);
    map.on("mousemove", point);
    return () => {
      map.off("moveend", refresh);
      map.off("mousemove", point);
      map.getContainer().style.cursor = "";
      openDotRef.current = () => false;
      group.remove();
      renderer.remove();
    };
  }, [mapRef, places]);

  return openDotRef;
}
