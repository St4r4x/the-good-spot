"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import "leaflet.markercluster";
import { useEffect, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlaceCard } from "@/components/place-card";
import { SchoolCard } from "@/components/school-card";
import { useTransitLayer } from "@/components/map/use-transit-layer";
import { useTripsLayer } from "@/components/map/use-trips-layer";
import { computeDifference, type PolygonFeature } from "@/lib/geo";
import { escapeHtml } from "@/lib/html";
import { MAP_COLORS } from "@/lib/map-colors";
import { visiblePadding } from "@/lib/map-padding";
import { attributionHtml, MAP_SOURCES } from "@/lib/map-sources";
import type { Poi, PoiGroup } from "@/lib/api";
import { myPlaceLabel, type MyPlace } from "@/lib/my-places";
import {
  distinctPlaces,
  filterBySport,
  nearestLabel,
  POI_GROUP_ICONS,
  type NearestPlace,
} from "@/lib/pois";
import type { Person } from "@/lib/people";
import { placeDetails } from "@/lib/place-details";
import { schoolSheet, type KnownSchool } from "@/lib/schools";
import { tripTimes, tripVerdict } from "@/lib/trip";
import { tripLines } from "@/lib/trip-lines";
import { House, Star } from "lucide-react";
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
  focus: { index: number; token: number } | null;
  shownPlace: ShownPlace | null;
  myPlaces: MyPlace[];
  placeFocus: { id: string; token: number } | null;
  onEditPlace: (place: MyPlace) => void;
  onRemovePlace: (place: MyPlace) => void;
  pois: Poi[];
  selectedSports: string[];
  nearest: NearestPlace[][];
  people: [Person, Person];
  limits: [number, number];
  onZoom: (zoom: number) => void;
};

const NO_TRIPS: HousingMarker["itineraries"] = [null, null];

// Those of the current settings only.
const tripsOf = (h?: HousingMarker) => (h && !h.timesOutdated ? h.itineraries : NO_TRIPS);

const DEFAULT_CENTER: [number, number] = [48.8566, 2.3522];

// One icon per group, shared by its markers: a zone can hold thousands of them.
const poiIcons = new Map<PoiGroup, L.DivIcon>();

const POIS_AT_ONCE = 1000;

function poiDivIcon(group: PoiGroup): L.DivIcon {
  const existing = poiIcons.get(group);
  if (existing) return existing;
  const Icon = POI_GROUP_ICONS[group];
  const icon = L.divIcon({
    className: "poi-marker",
    html: renderToStaticMarkup(<Icon size={14} />),
    iconSize: [26, 26],
  });
  poiIcons.set(group, icon);
  return icon;
}

function workplaceIcon(person: Person, color: string): L.DivIcon {
  return L.divIcon({
    className: "workplace-marker",
    html:
      `<div><span aria-hidden="true" style="background:${color}">${escapeHtml(person.initial)}</span>` +
      `${escapeHtml(person.label)}</div>`,
    iconSize: [0, 0],
  });
}

const HOUSE_SVG = renderToStaticMarkup(<House size={16} aria-hidden />);

function housingIcon(): L.DivIcon {
  return L.divIcon({ className: "housing-marker", html: HOUSE_SVG, iconSize: [32, 32] });
}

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

function poiMarker(poi: Poi): L.Marker {
  const marker = L.marker([poi.lat, poi.lon], { icon: poiDivIcon(poi.group) });
  // Written when it opens: there are thousands of them.
  marker.bindPopup(() => renderToStaticMarkup(<PlaceCard poi={poi} />), CARD_POPUP);
  marker.on("popupopen", async () => marker.setPopupContent(await cardHtml(poi)));
  return marker;
}

function housingPopupHtml(
  h: HousingMarker,
  myPlaces: MyPlace[],
  nearest: NearestPlace[],
  people: [Person, Person],
  limits: [number, number]
): string {
  const trips = tripTimes(h).map(
    (minutes, i) => `${escapeHtml(people[i].label)} : ${minutes} min`
  );
  return (
    `<strong>${escapeHtml(h.resolvedAddress)}</strong><br>` +
    `<span style="color:var(${h.inZone ? "--primary" : "--destructive"});font-weight:600">` +
    `${escapeHtml(tripVerdict(h, limits, people))}</span><br>` +
    (h.timesOutdated ? "Trajets à recalculer" : trips.join("<br>")) +
    myPlaces.map((place) => `<br>${escapeHtml(myPlaceLabel(place, h))}`).join("") +
    (nearest.length > 0
      ? `<br><span style="color:var(--muted-foreground)">${escapeHtml(nearest.map(nearestLabel).join(" · "))}</span>`
      : "")
  );
}

function currentPadding(map: L.Map): ReturnType<typeof visiblePadding> {
  return visiblePadding(
    map.getContainer().getBoundingClientRect(),
    document.querySelector("[data-map-panel]")?.getBoundingClientRect() ?? null,
    document.querySelector("[data-map-top]")?.getBoundingClientRect() ?? null
  );
}

function fitVisible(map: L.Map, bounds: L.LatLngBounds, maxZoom?: number): void {
  // Leaflet ignores a new view while it animates another, and the zone can come
  // right after the saved housings.
  map.fitBounds(bounds, { ...currentPadding(map), maxZoom, animate: false });
}

// Leaflet moves the map so that a popup fits in it, but does not know about the
// filters and the panel on top.
function keepPopupVisible({ target: map, popup }: L.PopupEvent): void {
  const { paddingTopLeft, paddingBottomRight } = currentPadding(map);
  popup.options.autoPanPaddingTopLeft = paddingTopLeft;
  popup.options.autoPanPaddingBottomRight = paddingBottomRight;
  popup.update();
}

export function IsochroneMap({
  work1,
  work2,
  intersection,
  housingMarkers,
  focus,
  shownPlace,
  myPlaces,
  placeFocus,
  onEditPlace,
  onRemovePlace,
  pois,
  selectedSports,
  nearest,
  people,
  limits,
  onZoom,
}: IsochroneMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.Layer[]>([]);
  const zoneBoundsRef = useRef<L.LatLngBounds | null>(null);
  const housingLayersRef = useRef<L.Marker[]>([]);
  const poiClusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const myPlaceLayersRef = useRef(new Map<string, L.Marker>());
  const placeActionsRef = useRef({ onEditPlace, onRemovePlace });
  // The one whose popup is open: its trips are drawn.
  const [openHousing, setOpenHousing] = useState<number | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: false }).setView(DEFAULT_CENTER, 12);
    L.control
      .zoom({ position: "topright", zoomInTitle: "Zoomer", zoomOutTitle: "Dézoomer" })
      .addTo(map);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: [MAP_SOURCES.osm, MAP_SOURCES.timetables, MAP_SOURCES.roads]
        .map(attributionHtml)
        .join(", "),
    }).addTo(map);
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
    draw(only(work1.polygon), { stroke: false, fillColor: MAP_COLORS.zone1, fillOpacity: 0.42 });
    draw(only(work2.polygon), { stroke: false, fillColor: MAP_COLORS.zone2, fillOpacity: 0.45 });
    draw(intersection, {
      color: MAP_COLORS.intersectionOutline,
      weight: 2.5,
      fillColor: MAP_COLORS.intersection,
      fillOpacity: 0.42,
    });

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
  useTripsLayer(mapRef, openHousing === null ? NO_TRIPS : tripsOf(housingMarkers[openHousing]));

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const report = () => onZoom(map.getZoom());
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
      L.marker([work.lat, work.lon], {
        icon: workplaceIcon(people[i], i === 0 ? MAP_COLORS.zone1 : MAP_COLORS.zone2),
        interactive: false,
        keyboard: false,
      }).addTo(map)
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [work1, work2, people]);

  // The rest of a housing only shows in its popup, which stays open when it changes.
  const housingPins = JSON.stringify(
    housingMarkers.map((h) => [h.id, h.lat, h.lon, h.inZone, h.resolvedAddress])
  );

  // Declared after the zone effect so housings are drawn above the zones.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const previousCount = housingLayersRef.current.length;
    housingLayersRef.current.forEach((layer) => map.removeLayer(layer));
    housingLayersRef.current = housingMarkers.map((h, i) => {
      const marker = L.marker([h.lat, h.lon], {
        icon: housingIcon(),
        alt: h.resolvedAddress,
        title: h.resolvedAddress,
        zIndexOffset: 1000,
      })
        .addTo(map)
        .bindPopup(housingPopupHtml(h, myPlaces, nearest[i], people, limits))
        .on("popupopen", () => setOpenHousing(i))
        .on("popupclose", () => setOpenHousing(null));
      marker.getElement()?.toggleAttribute("data-in-zone", h.inZone);
      return marker;
    });

    const points = housingMarkers.map((h) => L.latLng(h.lat, h.lon));
    if (points.length <= previousCount) {
      // Nothing was added: leave the view where the user put it.
    } else if (!zoneBoundsRef.current) {
      fitVisible(map, L.latLngBounds(points), 13);
    } else if (!zoneBoundsRef.current.contains(points[points.length - 1])) {
      fitVisible(map, L.latLngBounds(points.slice(-1)).extend(zoneBoundsRef.current));
    }
    // Everything else is only read here for the first content of the popups, which the
    // effect below keeps up to date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [housingPins]);

  useEffect(() => {
    housingMarkers.forEach((h, i) => {
      const marker = housingLayersRef.current[i];
      if (marker) marker.setPopupContent(housingPopupHtml(h, myPlaces, nearest[i], people, limits));
    });
  }, [myPlaces, nearest, housingMarkers, people, limits]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    const layer = housingLayersRef.current[focus.index];
    if (!layer) return;
    const trips = tripsOf(housingMarkers[focus.index]).flatMap(tripLines);
    if (trips.length > 0) {
      const points = trips.flatMap((line) => line.points);
      fitVisible(map, L.latLngBounds(points).extend(layer.getLatLng()), 15);
    } else {
      map.flyTo(layer.getLatLng(), Math.max(map.getZoom(), 13));
    }
    layer.openPopup();
    // The map only moves when a housing is asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !shownPlace) return;
    const { housing } = shownPlace;
    const place = "school" in shownPlace ? shownPlace.school : shownPlace.poi;
    // With the housing, to see where it is from there.
    fitVisible(map, L.latLngBounds([place, housing].map(({ lat, lon }) => [lat, lon])), 16);
    const popup = L.popup(CARD_POPUP).setLatLng([place.lat, place.lon]);
    if ("school" in shownPlace) {
      popup.setContent(schoolHtml(shownPlace.school)).openOn(map);
    } else {
      const { poi } = shownPlace;
      popup.setContent(renderToStaticMarkup(<PlaceCard poi={poi} />)).openOn(map);
      cardHtml(poi).then((html) => popup.setContent(html));
    }
  }, [shownPlace]);

  useEffect(() => {
    placeActionsRef.current = { onEditPlace, onRemovePlace };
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
            placeActionsRef.current.onEditPlace(place);
          },
          () => placeActionsRef.current.onRemovePlace(place)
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

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (poiClusterRef.current) {
      map.removeLayer(poiClusterRef.current);
      poiClusterRef.current = null;
    }
    const filtered = distinctPlaces(filterBySport(pois, selectedSports));
    if (filtered.length === 0) return;

    // The outline shown on hover is blue, the colour of the first person.
    const cluster = L.markerClusterGroup({ showCoverageOnHover: false }).addTo(map);
    poiClusterRef.current = cluster;
    // A large zone has tens of thousands of restaurants or stops: all at once, the page
    // would stop answering.
    let next = 0;
    let timer: number;
    function addSome() {
      const some = filtered.slice(next, (next += POIS_AT_ONCE));
      cluster.addLayers(some.map(poiMarker));
      if (next < filtered.length) timer = window.setTimeout(addSome);
    }
    addSome();
    return () => window.clearTimeout(timer);
  }, [pois, selectedSports]);

  return <div ref={containerRef} className="absolute inset-0 isolate" />;
}
