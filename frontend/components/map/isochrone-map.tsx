"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { addStreets, DEFAULT_CENTER, workplaceMarker } from "@/components/map/base-map";
import { PlaceCard } from "@/components/place-card";
import { SchoolCard } from "@/components/school-card";
import { useMapHold } from "@/components/map/use-map-hold";
import { usePlacesLayer } from "@/components/map/use-places-layer";
import { useTransitLayer } from "@/components/map/use-transit-layer";
import { useTripsLayer } from "@/components/map/use-trips-layer";
import type { Point } from "@/components/pointed-place";
import { computeDifference, type PolygonFeature } from "@/lib/geo";
import { escapeHtml } from "@/lib/html";
import { MAP_COLORS } from "@/lib/map-colors";
import { visiblePadding } from "@/lib/map-padding";
import { MAP_SOURCES } from "@/lib/map-sources";
import type { Poi } from "@/lib/api";
import type { MyPlace } from "@/lib/my-places";
import { distinctPlaces, filterBySport } from "@/lib/pois";
import type { Person } from "@/lib/people";
import { placeDetails } from "@/lib/place-details";
import { schoolSheet, type KnownSchool } from "@/lib/schools";
import { tripLines } from "@/lib/trip-lines";
import { isCalm } from "@/lib/use-touch";
import { House, MapPin, Star } from "lucide-react";
export type { HousingMarker } from "@/lib/housing";
import type { HousingMarker } from "@/lib/housing";

export type WorkResult = {
  lat: number;
  lon: number;
  polygon: PolygonFeature;
};

// Around a housing. It may not be among the places on the map.
export type ShownPlace = ({ school: KnownSchool } | { poi: Poi }) & { housing: HousingMarker };

type IsochroneMapProps = {
  work1: WorkResult | null;
  work2: WorkResult | null;
  intersection: PolygonFeature | null;
  housingMarkers: HousingMarker[];
  // The id of the one whose trips are drawn.
  chosen?: string;
  // Null when the map is touched where there is nothing.
  onChoose: (id: string | null) => void;
  // Where it was pressed for a while, or right clicked.
  pointed: Point | null;
  onPoint: (point: Point) => void;
  shownPlace: ShownPlace | null;
  myPlaces: MyPlace[];
  placeFocus: { id: string; token: number } | null;
  onEditPlace: (place: MyPlace) => void;
  onRemovePlace: (place: MyPlace) => void;
  pois: Poi[];
  selectedSports: string[];
  people: [Person, Person];
  onZoom: (zoom: number) => void;
};

const NO_TRIPS: HousingMarker["itineraries"] = [null, null];

// Those of the current settings only.
const tripsOf = (h?: HousingMarker) => (h && !h.timesOutdated ? h.itineraries : NO_TRIPS);

const HOUSE_SVG = renderToStaticMarkup(<House size={16} aria-hidden />);

function housingIcon(): L.DivIcon {
  return L.divIcon({ className: "housing-marker", html: HOUSE_SVG, iconSize: [32, 32] });
}

const PIN_ICON = L.divIcon({
  className: "pointed-marker",
  html: renderToStaticMarkup(<MapPin size={34} aria-hidden />),
  iconSize: [34, 34],
  iconAnchor: [17, 32],
});

const STAR_SVG = renderToStaticMarkup(<Star size={14} aria-hidden />);

function myPlaceIcon(name: string): L.DivIcon {
  return L.divIcon({
    className: "my-place-marker",
    html: `<div><span>${STAR_SVG}</span><b>${escapeHtml(name)}</b></div>`,
    iconSize: [0, 0],
    popupAnchor: [0, -14],
  });
}

function myPlacePopup(place: MyPlace, onEdit: () => void, onRemove: () => void): HTMLElement {
  const popup = document.createElement("div");
  popup.innerHTML =
    `<strong>${escapeHtml(place.name)}</strong><br>` +
    `<span style="color:var(--muted-foreground)">${escapeHtml(place.address)}</span>` +
    `<div class="popup-actions"><button type="button">Modifier</button>` +
    `<button type="button" data-destructive>Supprimer</button></div>`;
  const [edit, remove] = popup.querySelectorAll("button");
  edit.addEventListener("click", onEdit);
  remove.addEventListener("click", onRemove);
  return popup;
}

const CARD_POPUP: L.PopupOptions = { minWidth: 240 };

const schoolHtml = (school: KnownSchool) => renderToStaticMarkup(<SchoolCard school={school} />);

// The rest of what is known, once loaded.
async function cardHtml(poi: Poi): Promise<string> {
  const school = poi.schoolId ? await schoolSheet(poi.schoolId).catch(() => null) : null;
  if (school) return schoolHtml(school);
  return renderToStaticMarkup(<PlaceCard poi={poi} details={await placeDetails(poi)} />);
}

// What is known at once, then the rest.
function placePopup(poi: Poi, options?: L.PopupOptions): L.Popup {
  const popup = L.popup({ ...CARD_POPUP, ...options })
    .setLatLng([poi.lat, poi.lon])
    .setContent(renderToStaticMarkup(<PlaceCard poi={poi} />));
  cardHtml(poi).then((html) => popup.setContent(html));
  return popup;
}

function currentPadding(map: L.Map): ReturnType<typeof visiblePadding> {
  return visiblePadding(
    map.getContainer().getBoundingClientRect(),
    [...document.querySelectorAll("[data-map-panel]")].map((panel) => panel.getBoundingClientRect()),
    document.querySelector("[data-map-top]")?.getBoundingClientRect() ?? null
  );
}

function fitVisible(map: L.Map, bounds: L.LatLngBounds, maxZoom?: number, isFlying = false): void {
  const options = { ...currentPadding(map), maxZoom };
  // Unlike its other moves, this one can be replaced by the next one before its end.
  if (isFlying && !isCalm()) map.flyToBounds(bounds, { ...options, duration: 0.5 });
  // Leaflet ignores a new view while it animates another, and the zone can come
  // right after the saved housings.
  else map.fitBounds(bounds, { ...options, animate: false });
}

// Leaflet moves the map so that a popup fits in it, but does not know about the
// filters and the panel on top.
function keepPopupVisible({ target: map, popup }: L.PopupEvent): void {
  const { paddingTopLeft, paddingBottomRight } = currentPadding(map);
  popup.options.autoPanPaddingTopLeft = paddingTopLeft;
  popup.options.autoPanPaddingBottomRight = paddingBottomRight;
  popup.update();
}

// Above the lines (410), below the stations (420).
const VEIL_PANE = "veil";
const EVERYWHERE: L.LatLngTuple[] = [
  [-85, -180],
  [-85, 180],
  [85, 180],
  [85, -180],
];

// Fades all that is outside: the shared zone is what the map is about.
function veilAround(zone: PolygonFeature): L.Polygon {
  const { type, coordinates } = zone.geometry;
  const rings = type === "Polygon" ? coordinates : coordinates.flat();
  const holes = rings.map((ring) => ring.map(([lon, lat]): L.LatLngTuple => [lat, lon]));
  return L.polygon([EVERYWHERE, ...holes], {
    pane: VEIL_PANE,
    stroke: false,
    fillColor: MAP_COLORS.veil,
    fillOpacity: 0.55,
    interactive: false,
  });
}

export function IsochroneMap({
  work1,
  work2,
  intersection,
  housingMarkers,
  chosen,
  onChoose,
  pointed,
  onPoint,
  shownPlace,
  myPlaces,
  placeFocus,
  onEditPlace,
  onRemovePlace,
  pois,
  selectedSports,
  people,
  onZoom,
}: IsochroneMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.Layer[]>([]);
  const zoneBoundsRef = useRef<L.LatLngBounds | null>(null);
  const housingLayersRef = useRef(new Map<string, L.Marker>());
  const myPlaceLayersRef = useRef(new Map<string, L.Marker>());
  const actionsRef = useRef({ onChoose, onPoint, onEditPlace, onRemovePlace });
  // What the map was last fitted to.
  const fittedRef = useRef<string>(undefined);
  // A place around the chosen housing, which its trips would hide.
  const [isPlaceShown, setIsPlaceShown] = useState(false);

  const places = useMemo(
    () => distinctPlaces(filterBySport(pois, selectedSports)),
    [pois, selectedSports]
  );
  const openPlace = useCallback((poi: Poi, [dx, dy]: [number, number]) => {
    if (mapRef.current) placePopup(poi, { offset: [dx, dy - 8] }).openOn(mapRef.current);
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    // A long press is told by useMapHold.
    const options = { zoomControl: false, tapHold: false };
    const map = L.map(containerRef.current, options).setView(DEFAULT_CENTER, 12);
    L.control
      .zoom({ position: "topright", zoomInTitle: "Zoomer", zoomOutTitle: "Dézoomer" })
      .addTo(map);
    addStreets(map, [MAP_SOURCES.timetables, MAP_SOURCES.roads]);
    map.createPane(VEIL_PANE).style.zIndex = "412";
    map.on("popupopen", keepPopupVisible);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    layersRef.current.forEach((layer) => map.removeLayer(layer));
    layersRef.current = [];
    zoneBoundsRef.current = null;

    if (!work1 || !work2) return;

    // Each colour is drawn apart, not stacked, so that the streets stay visible
    // in the shared zone.
    const draw = (polygon: PolygonFeature | null, style: L.PathOptions) => {
      if (polygon) layersRef.current.push(L.geoJSON(polygon, { style }).addTo(map));
    };
    const only = (polygon: PolygonFeature) =>
      intersection ? computeDifference(polygon, intersection) : polygon;
    draw(only(work1.polygon), { stroke: false, fillColor: MAP_COLORS.zone1, fillOpacity: 0.62 });
    draw(only(work2.polygon), { stroke: false, fillColor: MAP_COLORS.zone2, fillOpacity: 0.62 });
    draw(intersection, { stroke: false, fillColor: MAP_COLORS.intersection, className: "shared-zone" });
    if (intersection) {
      layersRef.current.push(veilAround(intersection).addTo(map));
      draw(intersection, {
        pane: VEIL_PANE,
        color: MAP_COLORS.intersectionOutline,
        weight: 2.5,
        fill: false,
        interactive: false,
      });
    }

    // What each person can reach stretches far along the train lines: with a shared
    // zone, that is what the map shows.
    const bounds = intersection
      ? L.geoJSON(intersection)
          .getBounds()
          .extend([work1.lat, work1.lon])
          .extend([work2.lat, work2.lon])
      : L.geoJSON(work1.polygon).getBounds().extend(L.geoJSON(work2.polygon).getBounds());

    zoneBoundsRef.current = bounds;
    fitVisible(map, bounds);
  }, [work1, work2, intersection]);

  useTransitLayer(mapRef, intersection);
  const openDotRef = usePlacesLayer(mapRef, places, openPlace);

  useMapHold(mapRef, (point) => {
    mapRef.current?.closePopup();
    onPoint(point);
  });

  // Where there is no marker.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Leaflet closes an open popup right before: this touch was for that.
    let hasPopup = false;
    let hadPopup = false;
    const listeners: L.LeafletEventHandlerFnMap = {
      popupopen: () => (hasPopup = true),
      popupclose: () => (hasPopup = false),
      preclick: () => (hadPopup = hasPopup),
      click: ({ latlng }) => {
        if (openDotRef.current(latlng) || hadPopup) return;
        actionsRef.current.onChoose(null);
      },
      // A right click, or a long press on Android.
      contextmenu: ({ latlng: { lat, lng } }) => {
        map.closePopup();
        actionsRef.current.onPoint({ lat, lon: lng });
      },
    };
    map.on(listeners);
    return () => {
      map.off(listeners);
    };
  }, [openDotRef]);

  const chosenHousing = housingMarkers.find((h) => h.id === chosen);
  useTripsLayer(mapRef, isPlaceShown ? NO_TRIPS : tripsOf(chosenHousing));

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const report = () => {
      const zoom = map.getZoom();
      map.getContainer().dataset.zoom = zoom < 13 ? "far" : zoom < 15 ? "middle" : "close";
      onZoom(zoom);
    };
    report();
    map.on("zoomend", report);
    return () => {
      map.off("zoomend", report);
    };
  }, [onZoom]);

  // Apart from the zone, so that a new first name does not move the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !work1 || !work2) return;
    const markers = [work1, work2].map((work, i) =>
      workplaceMarker(work, people[i], i as 0 | 1).addTo(map)
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [work1, work2, people]);

  // The rest of a housing does not show on the map.
  const housingPins = JSON.stringify(
    housingMarkers.map((h) => [h.id, h.lat, h.lon, h.inZone, h.resolvedAddress])
  );

  // Declared after the zone effect so housings are drawn above the zones.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = housingLayersRef.current;

    const previousCount = layers.size;
    layers.forEach((marker) => marker.remove());
    layers.clear();
    for (const { id, lat, lon, inZone, resolvedAddress } of housingMarkers) {
      const choose = () => actionsRef.current.onChoose(id);
      const marker = L.marker([lat, lon], {
        icon: housingIcon(),
        alt: resolvedAddress,
        title: resolvedAddress,
        zIndexOffset: 1000,
      })
        .addTo(map)
        .on("click", choose)
        .on("contextmenu", (event) => {
          L.DomEvent.stop(event);
          choose();
        })
        .on("keydown", ({ originalEvent }: L.LeafletKeyboardEvent) => {
          if (originalEvent.key !== "Enter" && originalEvent.key !== " ") return;
          originalEvent.preventDefault();
          choose();
        });
      marker.getElement()?.toggleAttribute("data-in-zone", inZone);
      layers.set(id, marker);
    }

    const points = housingMarkers.map((h) => L.latLng(h.lat, h.lon));
    if (points.length <= previousCount) {
      // Nothing was added: leave the view where the user put it.
    } else if (!zoneBoundsRef.current) {
      fitVisible(map, L.latLngBounds(points), 13);
    } else if (!zoneBoundsRef.current.contains(points[points.length - 1])) {
      fitVisible(map, L.latLngBounds(points.slice(-1)).extend(zoneBoundsRef.current));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [housingPins]);

  useEffect(() => {
    const marker = chosen && housingLayersRef.current.get(chosen);
    if (!marker) return;
    marker.getElement()?.setAttribute("aria-current", "true");
    marker.setZIndexOffset(2000);
    return () => {
      marker.getElement()?.removeAttribute("aria-current");
      marker.setZIndexOffset(1000);
    };
  }, [chosen, housingPins]);

  // Also when a zone comes, which the map has just been fitted to.
  useEffect(() => {
    const map = mapRef.current;
    // From one to the next, it goes there: they are followed one after the other.
    const isFlying = fittedRef.current !== undefined && fittedRef.current !== chosen;
    fittedRef.current = chosen;
    if (!map || !chosenHousing) return;
    const { lat, lon } = chosenHousing;
    const points = tripsOf(chosenHousing).flatMap(tripLines).flatMap((line) => line.points);
    const bounds = L.latLngBounds(points).extend([lat, lon]);
    fitVisible(map, bounds, points.length > 0 ? 15 : Math.max(map.getZoom(), 13), isFlying);
    // The map only moves when a housing is asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, intersection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pointed) return;
    const at: L.LatLngTuple = [pointed.lat, pointed.lon];
    const marker = L.marker(at, { icon: PIN_ICON, interactive: false, zIndexOffset: 3000 }).addTo(map);
    // Its card can come over it.
    map.panInside(at, currentPadding(map));
    return () => {
      marker.remove();
    };
  }, [pointed]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !shownPlace) return;
    const { housing } = shownPlace;
    const place = "school" in shownPlace ? shownPlace.school : shownPlace.poi;
    // With the housing, to see where it is from there.
    fitVisible(map, L.latLngBounds([place, housing].map(({ lat, lon }) => [lat, lon])), 16);
    const popup =
      "school" in shownPlace
        ? L.popup(CARD_POPUP)
            .setLatLng([place.lat, place.lon])
            .setContent(schoolHtml(shownPlace.school))
        : placePopup(shownPlace.poi);
    popup
      .on("add", () => setIsPlaceShown(true))
      .on("remove", () => setIsPlaceShown(false))
      .openOn(map);
  }, [shownPlace]);

  useEffect(() => {
    actionsRef.current = { onChoose, onPoint, onEditPlace, onRemovePlace };
  });

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = myPlaceLayersRef.current;
    for (const place of myPlaces) {
      const marker = L.marker([place.lat, place.lon], {
        icon: myPlaceIcon(place.name),
        // Above the places of the filters, below the housings.
        zIndexOffset: 500,
      }).addTo(map);
      marker.bindPopup(
        myPlacePopup(
          place,
          () => {
            marker.closePopup();
            actionsRef.current.onEditPlace(place);
          },
          () => actionsRef.current.onRemovePlace(place)
        )
      );
      layers.set(place.id, marker);
    }
    return () => {
      layers.forEach((marker) => marker.remove());
      layers.clear();
    };
  }, [myPlaces]);

  // Declared after the effect that draws them: a new place is shown right away.
  useEffect(() => {
    const map = mapRef.current;
    const marker = placeFocus && myPlaceLayersRef.current.get(placeFocus.id);
    if (!map || !marker) return;
    map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14));
    marker.openPopup();
    // The form that had the focus is gone.
    marker.getElement()?.focus({ preventScroll: true });
  }, [placeFocus]);

  return <div ref={containerRef} className="absolute inset-0 isolate" />;
}
