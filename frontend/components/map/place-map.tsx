"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { addStreets, DEFAULT_CENTER } from "@/components/map/base-map";
import { MapCredits } from "@/components/map/map-credits";
import type { PolygonFeature } from "@/lib/geo";
import { pixelsFor } from "@/lib/home-place";
import { MAP_COLORS } from "@/lib/map-colors";
import { MAP_SOURCES } from "@/lib/map-sources";
import { isCalm } from "@/lib/use-touch";
import { cn } from "@/lib/utils";
import { MapPin } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

// Around a point, or all of a town or a zone.
export type Aim = { lat: number; lon: number; zoom: number } | { around: PolygonFeature; center?: L.LatLngTuple };
export type Landing = {
  lat: number;
  lon: number;
  zoom: number;
  // Otherwise it is only closer or further.
  isMoved: boolean;
};

export type PlaceMapProps = {
  // Where to go. A new object to go there again.
  aim: Aim | null;
  zone: PolygonFeature | null;
  // Of the town.
  outline: PolygonFeature | null;
  // How far from the pin the housing can be. Null when that is not known, or exact.
  meters: number | null;
  // It starts to be moved by hand.
  onLift: () => void;
  // It stopped. Null when it is where it was.
  onLand: (landing: Landing | null) => void;
};

// Less is only rounding.
const SAME_PIXELS = 3;
// Another tap can still make it a double one, which zooms.
const DOUBLE_TAP_MS = 260;
const LARGEST_CIRCLE = 72;
const SOURCES = [MAP_SOURCES.osm, MAP_SOURCES.roads];

// The zoom at which all of it is in sight when `center` is in the middle.
function targetOf(map: L.Map, aim: Aim): { center: L.LatLng; zoom: number } {
  if ("zoom" in aim) return { center: L.latLng(aim.lat, aim.lon), zoom: aim.zoom };
  const bounds = L.geoJSON(aim.around).getBounds();
  const center = aim.center ? L.latLng(aim.center) : bounds.getCenter();
  const north = Math.max(bounds.getNorth() - center.lat, center.lat - bounds.getSouth());
  const east = Math.max(bounds.getEast() - center.lng, center.lng - bounds.getWest());
  const all = L.latLngBounds([center.lat - north, center.lng - east], [center.lat + north, center.lng + east]);
  return { center, zoom: Math.min(map.getBoundsZoom(all, false, L.point(24, 24)), 15) };
}

// The pin stays in the middle, and the map slides under it.
export function PlaceMap({ aim, zone, outline, meters, onLift, onLand }: PlaceMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  // Where it was last known to be.
  const lastRef = useRef<{ center: L.LatLng; zoom: number }>({ center: L.latLng(DEFAULT_CENTER), zoom: 12 });
  // Whether it is going there by itself, or is moved by hand, or only takes its new size.
  const isGoingRef = useRef(false);
  const isHeldRef = useRef(false);
  const isFittingRef = useRef(false);
  const [isLifted, setIsLifted] = useState(false);
  const [view, setView] = useState({ lat: DEFAULT_CENTER[0], zoom: 12 });

  // Leaflet tells it as a move.
  const quietly = useEffectEvent((change: () => void) => {
    isFittingRef.current = true;
    change();
    isFittingRef.current = false;
  });
  const lift = useEffectEvent(() => {
    if (isGoingRef.current || isFittingRef.current) return;
    isHeldRef.current = true;
    setIsLifted(true);
    onLift();
  });
  const land = useEffectEvent((map: L.Map) => {
    if (isFittingRef.current) return;
    // What they see under the pin counts, even if the map took another size meanwhile.
    if (isHeldRef.current) quietly(() => map.invalidateSize({ animate: false, pan: false }));
    const [center, zoom] = [map.getCenter(), map.getZoom()];
    const last = lastRef.current;
    const isMoved = map.project(center, zoom).distanceTo(map.project(last.center, zoom)) > SAME_PIXELS;
    const isSame = !isMoved && zoom === last.zoom;
    const wasGoing = isGoingRef.current;
    // Only stopped on its way, to go on or somewhere else.
    if (wasGoing && !isSame) return;
    isGoingRef.current = false;
    isHeldRef.current = false;
    setIsLifted(false);
    setView({ lat: center.lat, zoom });
    if (isSame) {
      if (!wasGoing) onLand(null);
      return;
    }
    // Only closer, it is still about the same point.
    const kept = isMoved ? center : last.center;
    lastRef.current = { center: kept, zoom };
    onLand({ lat: kept.lat, lon: kept.lng, zoom, isMoved });
  });

  const fit = useEffectEvent((map: L.Map) => {
    // Once it is put down.
    if (isHeldRef.current) return;
    const { center, zoom } = lastRef.current;
    quietly(() => map.invalidateSize({ animate: false }).setView(center, zoom, { animate: false }));
    if (isGoingRef.current) land(map);
  });

  useEffect(() => {
    const container = containerRef.current!;
    const map = L.map(container, {
      zoomControl: false,
      // Its own mention is too long here.
      attributionControl: false,
      // On the pin, not on the finger.
      touchZoom: "center",
      doubleClickZoom: "center",
      scrollWheelZoom: "center",
      // The streets say how close it can be.
      minZoom: 9,
    }).setView(lastRef.current.center, lastRef.current.zoom);
    L.control.zoom({ position: "topright", zoomInTitle: "Zoomer", zoomOutTitle: "Dézoomer" }).addTo(map);
    addStreets(map);
    mapRef.current = map;

    let tap: number | undefined;
    const forgetTap = () => window.clearTimeout(tap);
    map.on("click", ({ latlng }) => {
      forgetTap();
      tap = window.setTimeout(() => map.panTo(latlng, { animate: !isCalm() }), DOUBLE_TAP_MS);
    });
    map.on("dblclick dragstart zoomstart", forgetTap);
    map.on("movestart", () => lift());
    map.on("moveend", () => land(map));
    // A hand stops it wherever it was going.
    const stopGoing = () => void (isGoingRef.current = false);
    const inputs = ["pointerdown", "wheel", "keydown"] as const;
    for (const input of inputs) container.addEventListener(input, stopGoing, { capture: true, passive: true });
    // The card under it is not always as high.
    const observer = new ResizeObserver(() => fit(map));
    observer.observe(container);
    return () => {
      forgetTap();
      for (const input of inputs) container.removeEventListener(input, stopGoing, { capture: true });
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !aim) return;
    quietly(() => map.invalidateSize({ animate: false }));
    const target = targetOf(map, aim);
    lastRef.current = target;
    isGoingRef.current = true;
    isHeldRef.current = false;
    map.setView(target.center, target.zoom, { animate: !isCalm() });
  }, [aim]);

  useEffect(() => {
    if (!mapRef.current || !zone) return;
    const layer = L.geoJSON(zone, {
      interactive: false,
      style: { color: MAP_COLORS.intersectionOutline, weight: 2, fillColor: MAP_COLORS.intersection, fillOpacity: 0.2 },
    }).addTo(mapRef.current);
    return () => void layer.remove();
  }, [zone]);

  useEffect(() => {
    if (!mapRef.current || !outline) return;
    const layer = L.geoJSON(outline, {
      interactive: false,
      style: { color: MAP_COLORS.ink, weight: 2, dashArray: "7 6", fill: false },
    }).addTo(mapRef.current);
    return () => void layer.remove();
  }, [outline]);

  const size = meters && 2 * Math.min(pixelsFor(view.lat, view.zoom, meters), LARGEST_CIRCLE);
  return (
    <>
      <div
        ref={containerRef}
        role="region"
        aria-label="Carte à déplacer sous l'épingle"
        className="absolute inset-0 isolate focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring"
      />
      {size && (
        <div
          aria-hidden
          style={{ width: size, height: size }}
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 rounded-full border-2 border-foreground bg-foreground/12"
        />
      )}
      <MapPin
        aria-hidden
        strokeWidth={1.5}
        // Its point is in the middle.
        className={cn(
          "pointer-events-none absolute top-1/2 left-1/2 size-11 -translate-x-1/2 -translate-y-[91.7%] fill-foreground text-card transition-transform duration-150 motion-reduce:transition-none [&_circle]:fill-card",
          isLifted && "-translate-y-[112%]"
        )}
      />
      <div className="pointer-events-none absolute right-0 bottom-0">
        <MapCredits sources={SOURCES} isAlways />
      </div>
    </>
  );
}
