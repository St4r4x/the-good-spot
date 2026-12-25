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
};

const DEFAULT_CENTER: [number, number] = [48.8566, 2.3522];

L.Icon.Default.mergeOptions({
  iconUrl: "/leaflet/marker-icon.png",
  iconRetinaUrl: "/leaflet/marker-icon-2x.png",
  shadowUrl: "/leaflet/marker-shadow.png",
});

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

function housingPopupHtml(h: HousingMarker, nearestSchool: NearestPoi | null): string {
  return (
    `<strong>${escapeHtml(h.resolvedAddress)}</strong><br>` +
    `<span style="color:${h.inZone ? MAP_COLORS.zone1 : "#8a5230"};font-weight:600">` +
    `${h.inZone ? "Dans la zone" : "Hors zone"}</span><br>` +
    (h.timesOutdated
      ? "Trajets à recalculer"
      : `Trajet lieu 1 : ${h.timeToWork1Minutes} min<br>` +
        `Trajet lieu 2 : ${h.timeToWork2Minutes} min`) +
    (nearestSchool
      ? `<br>École la plus proche : ${escapeHtml(poiLabel(nearestSchool.poi))}, à ${nearestSchool.distanceMeters} m`
      : "")
  );
}

function fitVisible(map: L.Map, bounds: L.LatLngBounds, maxZoom?: number): void {
  const panel = document.querySelector("[data-map-panel]");
  const padding = visiblePadding(
    map.getContainer().getBoundingClientRect(),
    panel?.getBoundingClientRect() ?? null
  );
  map.fitBounds(bounds, { ...padding, maxZoom });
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
}: IsochroneMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.Layer[]>([]);
  const zoneBoundsRef = useRef<L.LatLngBounds | null>(null);
  const housingLayersRef = useRef<L.CircleMarker[]>([]);
  const poiClusterRef = useRef<L.MarkerClusterGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { zoomControl: false }).setView(DEFAULT_CENTER, 12);
    // The panel covers the top-left corner on desktop, the legend the top-right
    // one on mobile.
    const desktop = window.matchMedia("(min-width: 768px)");
    const zoomPosition = () => (desktop.matches ? "topright" : "topleft");
    const zoomControl = L.control
      .zoom({ position: zoomPosition(), zoomInTitle: "Zoomer", zoomOutTitle: "Dézoomer" })
      .addTo(map);
    const moveZoomControl = () => zoomControl.setPosition(zoomPosition());
    desktop.addEventListener("change", moveZoomControl);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    mapRef.current = map;

    return () => {
      desktop.removeEventListener("change", moveZoomControl);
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
      style: { color: MAP_COLORS.zone1, weight: 1.5, fillOpacity: 0.08 },
    }).addTo(map);
    const zone2 = L.geoJSON(work2.polygon, {
      style: { color: MAP_COLORS.zone2, weight: 1.5, fillOpacity: 0.08 },
    }).addTo(map);
    const marker1 = L.marker([work1.lat, work1.lon]).addTo(map).bindPopup("Lieu de travail 1");
    const marker2 = L.marker([work2.lat, work2.lon]).addTo(map).bindPopup("Lieu de travail 2");
    layersRef.current.push(zone1, zone2, marker1, marker2);

    const bounds = zone1.getBounds().extend(zone2.getBounds());

    if (intersection) {
      const intersectionLayer = L.geoJSON(intersection, {
        style: { color: MAP_COLORS.intersection, weight: 2.5, fillOpacity: 0.3 },
      }).addTo(map);
      layersRef.current.push(intersectionLayer);
    }

    zoneBoundsRef.current = bounds;
    fitVisible(map, bounds);
  }, [work1, work2, intersection]);

  // Declared after the zone effect so housings are drawn above the zones.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const previousCount = housingLayersRef.current.length;
    housingLayersRef.current.forEach((layer) => map.removeLayer(layer));
    housingLayersRef.current = housingMarkers.map((h, i) =>
      L.circleMarker([h.lat, h.lon], {
        radius: 9,
        color: h.inZone ? MAP_COLORS.zone1 : "#8a8f8f",
        fillColor: h.inZone ? MAP_COLORS.housingIn : MAP_COLORS.housingOut,
        fillOpacity: 0.9,
        weight: 2,
      })
        .addTo(map)
        .bindPopup(housingPopupHtml(h, nearestSchools[i]))
    );

    const points = housingMarkers.map((h) => L.latLng(h.lat, h.lon));
    if (points.length <= previousCount) {
      // Nothing was added: leave the view where the user put it.
    } else if (!zoneBoundsRef.current) {
      fitVisible(map, L.latLngBounds(points), 13);
    } else if (!zoneBoundsRef.current.contains(points[points.length - 1])) {
      fitVisible(map, L.latLngBounds(points.slice(-1)).extend(zoneBoundsRef.current));
    }
    // nearestSchools intentionally omitted: it's only read here for initial popup
    // content, and changes to it alone are patched by the effect below without
    // rebuilding the whole map (see finding: full rebuild on POI-filter toggle).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [housingMarkers]);

  useEffect(() => {
    housingMarkers.forEach((h, i) => {
      const marker = housingLayersRef.current[i];
      if (marker) marker.setPopupContent(housingPopupHtml(h, nearestSchools[i]));
    });
  }, [nearestSchools, housingMarkers]);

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
