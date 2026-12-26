import L from "leaflet";
import { useEffect, useMemo, useState, type RefObject } from "react";
import type { PolygonFeature } from "@/lib/geo";
import { escapeHtml } from "@/lib/html";
import { MAP_COLORS } from "@/lib/map-colors";
import { attributionHtml, MAP_SOURCES } from "@/lib/map-sources";
import {
  fetchTransit,
  linesByMode,
  namedStations,
  stationsInZone,
  textColorOn,
  type Station,
  type Transit,
  type TransitLine,
} from "@/lib/transit";

// Above the zones (400), below the markers (600).
const PANES = { "transit-lines": 410, "transit-stations": 420, "transit-names": 430 };

// How far from its centre a station can be touched, on top of its radius.
const TOUCH_TOLERANCE = 12;
// Below this zoom, only the hubs are drawn: the others would touch each other.
const ALL_STATIONS_ZOOM = 14;

function isHub(station: Station): boolean {
  return station.lines.length >= 3;
}

function lineWeight(zoom: number): number {
  if (zoom < 12) return 1.2;
  if (zoom < 13) return 1.6;
  return zoom < 14 ? 2.2 : 3.5;
}

// From far they are all there at once: quieter, for the zone to be seen first.
function lineOpacity(zoom: number): number {
  if (zoom < 13) return 0.6;
  return zoom < 14 ? 0.8 : 1;
}

function stationRadius(station: Station, zoom: number): number {
  const hub = isHub(station);
  if (zoom < 13) return hub ? 3.2 : 1.8;
  if (zoom < 14) return hub ? 4.5 : 3;
  return hub ? 6 : 4.5;
}

function stationPopupHtml(station: Station, lines: TransitLine[]): string {
  const rows = linesByMode(station, lines).map(
    ({ label, lines: group }) =>
      `<div class="station-lines">${label} ` +
      group
        .map(
          ({ name, color }) =>
            `<span style="background:${color};color:${textColorOn(color)}">${escapeHtml(name)}</span>`
        )
        .join(" ") +
      "</div>"
  );
  return `<strong>${escapeHtml(station.name)}</strong>${rows.join("")}`;
}

// Draws the rail lines of Île-de-France, and the stations of the shared zone.
export function useTransitLayer(
  mapRef: RefObject<L.Map | null>,
  zone: PolygonFeature | null
): void {
  const [transit, setTransit] = useState<Transit | null>(null);
  const stations = useMemo(() => stationsInZone(transit?.stations ?? [], zone), [transit, zone]);

  useEffect(() => {
    let cancelled = false;
    fetchTransit()
      .then((loaded) => {
        if (!cancelled) setTransit(loaded);
      })
      // The rest of the map does not depend on it.
      .catch((err) => console.error("Transit lines could not be loaded", err));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !transit) return;
    for (const [name, zIndex] of Object.entries(PANES)) {
      (map.getPane(name) ?? map.createPane(name)).style.zIndex = String(zIndex);
    }

    const options = { pane: "transit-lines", interactive: false };
    const casing = L.polyline(
      transit.lines.flatMap((line) => line.paths),
      { ...options, color: "#ffffff", opacity: 0.75, attribution: attributionHtml(MAP_SOURCES.transit) }
    );
    const lines = L.featureGroup(
      transit.lines.map((line) => L.polyline(line.paths, { ...options, color: line.color }))
    );
    const resize = () => {
      const weight = lineWeight(map.getZoom());
      casing.setStyle({ weight: weight + 2 });
      lines.setStyle({ weight, opacity: lineOpacity(map.getZoom()) });
    };
    resize();
    casing.addTo(map);
    lines.addTo(map);
    map.on("zoomend", resize);
    return () => {
      map.off("zoomend", resize);
      casing.remove();
      lines.remove();
    };
  }, [mapRef, transit]);

  // Declared after the lines effect, which creates the panes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !transit || stations.length === 0) return;

    const renderer = L.canvas({ pane: "transit-stations", tolerance: TOUCH_TOLERANCE });
    const dots = stations.map((station) =>
      L.circleMarker([station.lat, station.lon], {
        renderer,
        pane: "transit-stations",
        color: MAP_COLORS.ink,
        fillColor: "#ffffff",
        fillOpacity: 1,
      }).on("click", (e) => {
        // The map under it was not touched.
        L.DomEvent.stopPropagation(e);
        openNearest(e.originalEvent);
      })
    );
    const dotLayer = L.layerGroup();
    const nameLayer = L.layerGroup();

    // Where stations are close, the one Leaflet reports is not always the one
    // that was aimed at. Its latlng is the station's, not where it was touched.
    function openNearest(event: MouseEvent) {
      const touched = map!.mouseEventToLatLng(event);
      const drawn = stations.filter((_, i) => dotLayer.hasLayer(dots[i]));
      const [nearest] = drawn.sort(
        (a, b) => touched.distanceTo([a.lat, a.lon]) - touched.distanceTo([b.lat, b.lon])
      );
      map!.openPopup(stationPopupHtml(nearest, transit!.lines), [nearest.lat, nearest.lon]);
    }

    const refresh = () => {
      const zoom = map.getZoom();
      dots.forEach((dot, i) => {
        if (zoom < ALL_STATIONS_ZOOM && !isHub(stations[i])) {
          dotLayer.removeLayer(dot);
          return;
        }
        dotLayer.addLayer(dot);
        dot.setRadius(stationRadius(stations[i], zoom));
        dot.setStyle({ weight: zoom < 13 ? 1.2 : 1.8 });
      });
      nameLayer.clearLayers();
      namedStations(stations, (s) => map.project([s.lat, s.lon], zoom), zoom).forEach((s) =>
        L.tooltip([s.lat, s.lon], {
          pane: "transit-names",
          className: "station-name",
          content: escapeHtml(s.name),
          direction: "right",
          offset: [5, 0],
          permanent: true,
          opacity: 1,
        }).addTo(nameLayer)
      );
    };
    dotLayer.addTo(map);
    nameLayer.addTo(map);
    refresh();
    map.on("zoomend", refresh);
    return () => {
      map.off("zoomend", refresh);
      dotLayer.remove();
      nameLayer.remove();
      renderer.remove();
    };
  }, [mapRef, transit, stations]);
}
