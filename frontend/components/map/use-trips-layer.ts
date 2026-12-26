import L from "leaflet";
import { useEffect, type RefObject } from "react";
import { lineColors, RIDE_NAMES, type Itinerary, type Ride } from "@/lib/itinerary";
import { MAP_COLORS } from "@/lib/map-colors";
import { middleOf, tripLines, type TripLine } from "@/lib/trip-lines";

// Above the lines and the stations (430), below the markers (600).
const PANE = "trips";
const Z_INDEX = "440";

const WEIGHT = 6;
const ROUND: L.PolylineOptions = { pane: PANE, interactive: false, lineCap: "round", lineJoin: "round" };

function rideIcon(ride: Ride): L.DivIcon {
  const label = document.createElement("span");
  label.textContent = ride.line ?? RIDE_NAMES[ride.kind];
  Object.assign(label.style, lineColors(ride));
  return L.divIcon({ className: "trip-ride", html: label, iconSize: [0, 0] });
}

function drawLine({ points, onFoot, ride }: TripLine): L.Layer[] {
  if (points.length < 2) return [];
  const casing = L.polyline(points, { ...ROUND, color: "#ffffff", weight: WEIGHT + 5 });
  const color = (ride && lineColors(ride)?.backgroundColor) ?? MAP_COLORS.ink;
  const line = L.polyline(points, {
    ...ROUND,
    color,
    weight: WEIGHT,
    // Dots.
    ...(onFoot && { dashArray: "0.1 10" }),
  });
  if (!ride) return [casing, line];
  const stops = [points[0], points[points.length - 1]].map((point) =>
    L.circleMarker(point, {
      pane: PANE,
      interactive: false,
      radius: 5,
      weight: 2,
      color: MAP_COLORS.ink,
      fillColor: "#ffffff",
      fillOpacity: 1,
    })
  );
  const name = L.marker(middleOf(points), {
    pane: PANE,
    interactive: false,
    keyboard: false,
    icon: rideIcon(ride),
  });
  return [casing, line, ...stops, name];
}

// Draws the trips of a housing, already described in the list. The other lines fade.
export function useTripsLayer(
  mapRef: RefObject<L.Map | null>,
  itineraries: (Itinerary | null)[]
): void {
  useEffect(() => {
    const map = mapRef.current;
    const layers = itineraries.flatMap(tripLines).flatMap(drawLine);
    if (!map || layers.length === 0) return;
    (map.getPane(PANE) ?? map.createPane(PANE)).style.zIndex = Z_INDEX;
    const group = L.layerGroup(layers).addTo(map);
    const container = map.getContainer();
    container.toggleAttribute("data-trips", true);
    return () => {
      group.remove();
      container.removeAttribute("data-trips");
    };
  }, [mapRef, itineraries]);
}
