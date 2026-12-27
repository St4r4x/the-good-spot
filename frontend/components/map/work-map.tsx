"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { addStreets, DEFAULT_CENTER, workplaceMarker } from "@/components/map/base-map";
import type { Person } from "@/lib/people";
import type { Suggestion } from "@/lib/suggestions";
import { useEffect, useRef } from "react";

type WorkMapProps = {
  places: [Suggestion | null, Suggestion | null];
  people: [Person, Person];
};

// Where both of them work, as soon as it is chosen: beside the first questions on a computer.
export function WorkMap({ places, people }: WorkMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [place1, place2] = places;

  useEffect(() => {
    const map = L.map(containerRef.current!, { zoomControl: false }).setView(DEFAULT_CENTER, 12);
    addStreets(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const known = [place1, place2].filter((place) => place !== null);
    if (!map || !known.length) return;
    const bounds = L.latLngBounds(known.map(({ lat, lon }): L.LatLngTuple => [lat, lon]));
    map.fitBounds(bounds, { padding: [120, 120], maxZoom: 14 });
  }, [place1, place2]);

  // Apart, so that a first name does not move the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = [place1, place2].flatMap((place, i) =>
      place ? [workplaceMarker(place, people[i], i as 0 | 1).addTo(map)] : []
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [place1, place2, people]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Carte de vos lieux de travail"
      className="absolute inset-0 isolate"
    />
  );
}
