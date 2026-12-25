"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import "leaflet.markercluster";
import { useEffect, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PolygonFeature } from "@/lib/geo";
import { MAP_COLORS } from "@/lib/map-colors";
import { visiblePadding } from "@/lib/map-padding";
import type { Poi, PoiGroup } from "@/lib/api";
import { filterBySport, POI_GROUP_ICONS, POI_GROUP_LABELS, poiLabel, sportLabel } from "@/lib/pois";
import type { NearestPoi } from "@/lib/pois";
import type { Person } from "@/lib/people";
import { tripTimes, tripVerdict } from "@/lib/trip";
import { House } from "lucide-react";
export type { HousingMarker } from "@/lib/housing";
import type { HousingMarker } from "@/lib/housing";

export type WorkResult = {
  lat: number;
  lon: number;
  polygon: PolygonFeature;
};

type IsochroneMapProps = {
  work1: WorkResult | null;
  work2: WorkResult | null;
  intersection: PolygonFeature | null;
  housingMarkers: HousingMarker[];
  focus: { index: number; token: number } | null;
  pois: Poi[];
  selectedSports: string[];
  nearestSchools: (NearestPoi | null)[];
  people: [Person, Person];
  limits: [number, number];
};

const DEFAULT_CENTER: [number, number] = [48.8566, 2.3522];

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!
  ));
}

function poiDivIcon(group: PoiGroup): L.DivIcon {
  const Icon = POI_GROUP_ICONS[group];
  return L.divIcon({
    className: "poi-marker",
    html: renderToStaticMarkup(<Icon size={14} />),
    iconSize: [26, 26],
  });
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

function housingPopupHtml(
  h: HousingMarker,
  nearestSchool: NearestPoi | null,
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
    (nearestSchool
      ? `<br>École la plus proche : ${escapeHtml(poiLabel(nearestSchool.poi))}, à ${nearestSchool.distanceMeters} m`
      : "")
  );
}

function fitVisible(map: L.Map, bounds: L.LatLngBounds, options?: L.FitBoundsOptions): void {
  const panel = document.querySelector("[data-map-panel]");
  const padding = visiblePadding(
    map.getContainer().getBoundingClientRect(),
    panel?.getBoundingClientRect() ?? null,
    document.querySelector("[data-map-top]")?.getBoundingClientRect() ?? null
  );
  map.fitBounds(bounds, { ...padding, ...options });
}

export function IsochroneMap({
  work1,
  work2,
  intersection,
  housingMarkers,
  focus,
  pois,
  selectedSports,
  nearestSchools,
  people,
  limits,
}: IsochroneMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.Layer[]>([]);
  const zoneBoundsRef = useRef<L.LatLngBounds | null>(null);
  const housingLayersRef = useRef<L.Marker[]>([]);
  const poiClusterRef = useRef<L.MarkerClusterGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: false }).setView(DEFAULT_CENTER, 12);
    // On mobile the top is taken by the search bar, and pinching zooms.
    if (window.matchMedia("(min-width: 768px)").matches) {
      L.control
        .zoom({ position: "topright", zoomInTitle: "Zoomer", zoomOutTitle: "Dézoomer" })
        .addTo(map);
    }
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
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

    const zone1 = L.geoJSON(work1.polygon, {
      style: { stroke: false, fillColor: MAP_COLORS.zone1, fillOpacity: 0.5 },
    }).addTo(map);
    const zone2 = L.geoJSON(work2.polygon, {
      style: { stroke: false, fillColor: MAP_COLORS.zone2, fillOpacity: 0.55 },
    }).addTo(map);
    const [marker1, marker2] = [work1, work2].map((work, i) =>
      L.marker([work.lat, work.lon], {
        icon: workplaceIcon(people[i], i === 0 ? MAP_COLORS.zone1 : MAP_COLORS.zone2),
        interactive: false,
        keyboard: false,
      }).addTo(map)
    );
    layersRef.current.push(zone1, zone2, marker1, marker2);

    const bounds = zone1.getBounds().extend(zone2.getBounds());

    if (intersection) {
      const intersectionLayer = L.geoJSON(intersection, {
        style: {
          color: MAP_COLORS.intersectionOutline,
          weight: 2,
          fillColor: MAP_COLORS.intersection,
          fillOpacity: 0.45,
        },
      }).addTo(map);
      layersRef.current.push(intersectionLayer);
    }

    zoneBoundsRef.current = bounds;
    fitVisible(map, bounds);
    // `people` changes with the workplaces it names, never on its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work1, work2, intersection]);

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
        .bindPopup(housingPopupHtml(h, nearestSchools[i], people, limits));
      marker.getElement()?.toggleAttribute("data-in-zone", h.inZone);
      return marker;
    });

    const points = housingMarkers.map((h) => L.latLng(h.lat, h.lon));
    if (points.length <= previousCount) {
      // Nothing was added: leave the view where the user put it.
    } else if (!zoneBoundsRef.current) {
      // Leaflet ignores a new view while it animates another: without this, a
      // zone arriving right after the saved housings would not be fitted.
      fitVisible(map, L.latLngBounds(points), { maxZoom: 13, animate: false });
    } else if (!zoneBoundsRef.current.contains(points[points.length - 1])) {
      fitVisible(map, L.latLngBounds(points.slice(-1)).extend(zoneBoundsRef.current));
    }
    // nearestSchools, people and limits intentionally omitted: they're only read
    // here for initial popup content, and changes to them alone are patched by
    // the effect below without rebuilding the whole map (see finding: full rebuild on POI-filter toggle).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [housingMarkers]);

  useEffect(() => {
    housingMarkers.forEach((h, i) => {
      const marker = housingLayersRef.current[i];
      if (marker) marker.setPopupContent(housingPopupHtml(h, nearestSchools[i], people, limits));
    });
  }, [nearestSchools, housingMarkers, people, limits]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    const layer = housingLayersRef.current[focus.index];
    if (!layer) return;
    map.flyTo(layer.getLatLng(), Math.max(map.getZoom(), 13));
    layer.openPopup();
  }, [focus]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (poiClusterRef.current) {
      map.removeLayer(poiClusterRef.current);
      poiClusterRef.current = null;
    }
    const filtered = filterBySport(pois, selectedSports);
    if (filtered.length === 0) return;

    const cluster = L.markerClusterGroup();
    filtered.forEach((poi) => {
      const groupLabel = poi.group === "sport" ? sportLabel(poi) : POI_GROUP_LABELS[poi.group];
      L.marker([poi.lat, poi.lon], { icon: poiDivIcon(poi.group) })
        .bindPopup(
          `<strong>${escapeHtml(poiLabel(poi))}</strong><br>${escapeHtml(groupLabel)}`
        )
        .addTo(cluster);
    });
    cluster.addTo(map);
    poiClusterRef.current = cluster;
  }, [pois, selectedSports]);

  return <div ref={containerRef} className="absolute inset-0 isolate" />;
}
