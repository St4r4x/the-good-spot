"use client";

import { HousingForm } from "@/components/housing-form";
import { HousingList } from "@/components/housing-list";
import { MapLegend } from "@/components/map/map-legend";
import { Panel } from "@/components/panel";
import { PoiFilters } from "@/components/poi-filters";
import { Button } from "@/components/ui/button";
import { WorkplaceForm } from "@/components/workplace-form";
import { ApiError, fetchHousing, fetchIsochrone, fetchPois, type Poi, type PoiGroup, type TravelMode } from "@/lib/api";
import { computeIntersection, computeUnion, type PolygonFeature } from "@/lib/geo";
import { buildHousingMarker, refreshHousing } from "@/lib/housing";
import type { HousingDetails } from "@/lib/housing-details";
import { nearestPoi, poiBbox, poisInZone, sportsInZone } from "@/lib/pois";
import { accountAccess } from "@/lib/profile";
import { supabase } from "@/lib/supabase/client";
import {
  detailsToHousingUpdate,
  housingSearchRowToMarker,
  markerToHousingSearchInsert,
  markerToRetestUpdate,
  savedToWorkplacesUpsert,
  travelInputsChanged,
  travelSettings,
  workplacesRowToDefaultPoiGroups,
  workplacesRowToSaved,
  type HousingSearchRow,
  type SavedWorkplaces,
  type TravelSettings,
} from "@/lib/sync";
import type { HousingMarker, WorkResult } from "@/components/map/isochrone-map";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

const IsochroneMap = dynamic(
  () => import("@/components/map/isochrone-map").then((m) => m.IsochroneMap),
  { ssr: false }
);

// Below this width the panel is a bottom sheet that covers the map.
function isPanelBesideMap(): boolean {
  return window.matchMedia?.("(min-width: 768px)").matches ?? false;
}

// A housing that could not be saved has no id.
function isSameHousing(a: HousingMarker, b: HousingMarker): boolean {
  return a.id ? a.id === b.id : a === b;
}

export function IsochroneApp() {
  const router = useRouter();
  const [work1, setWork1] = useState<WorkResult | null>(null);
  const [work2, setWork2] = useState<WorkResult | null>(null);
  // Each workplace's modes, as used for the zone on screen.
  const [modes, setModes] = useState<[TravelMode[], TravelMode[]]>([[], []]);
  const [intersection, setIntersection] = useState<PolygonFeature | null>(null);
  const [housingMarkers, setHousingMarkers] = useState<HousingMarker[]>([]);
  const [resolved1, setResolved1] = useState<string | null>(null);
  const [resolved2, setResolved2] = useState<string | null>(null);
  const [workplaceError, setWorkplaceError] = useState<string | null>(null);
  const [housingError, setHousingError] = useState<string | null>(null);
  const [isLoadingWorkplaces, setIsLoadingWorkplaces] = useState(false);
  const [isLoadingHousing, setIsLoadingHousing] = useState(false);
  const [focus, setFocus] = useState<{ index: number; token: number } | null>(null);
  const [poiGroups, setPoiGroups] = useState<PoiGroup[]>([]);
  const [pois, setPois] = useState<Poi[]>([]);
  const [poiError, setPoiError] = useState<string | null>(null);
  const [selectedSports, setSelectedSports] = useState<string[]>([]);
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [account, setAccount] = useState<"loading" | "ready" | "error">("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);
  // Last inputs saved in the database, and last inputs a zone was computed
  // with. They differ when a save failed.
  const savedInputs = useRef<SavedWorkplaces | null>(null);
  const computedInputs = useRef<SavedWorkplaces | null>(null);
  const [initialWorkplaces, setInitialWorkplaces] = useState<SavedWorkplaces | undefined>(
    undefined
  );

  function foldPanelOverMap() {
    if (!isPanelBesideMap()) setPanelOpen(false);
  }

  async function handleRemoveHousing(index: number) {
    const removed = housingMarkers[index];
    setHousingError(null);
    if (removed.id) {
      const { error } = await supabase!.from("housing_searches").delete().eq("id", removed.id);
      if (error) {
        setHousingError("Ce logement n'a pas pu être supprimé. Réessayez.");
        return;
      }
    }
    setFocus(null);
    setHousingMarkers((prev) => prev.filter((h) => !isSameHousing(h, removed)));
  }

  function handleFocusHousing(index: number) {
    foldPanelOverMap();
    setFocus({ index, token: Date.now() });
  }

  useEffect(() => {
    if (!supabase) {
      router.replace("/login");
      return;
    }
    let cancelled = false;

    async function hydrate(userId: string): Promise<void> {
      const [profile, workplaces] = await Promise.all([
        supabase!.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
        supabase!.from("workplaces").select("*").eq("user_id", userId).maybeSingle(),
      ]);
      if (cancelled) return;
      const access = accountAccess(profile, workplaces);
      if (access === "onboarding") {
        router.replace("/onboarding");
        return;
      }
      if (access === "error") {
        setAccount("error");
        return;
      }
      const saved = workplacesRowToSaved(workplaces.data);
      savedInputs.current = saved;
      computedInputs.current = saved;
      setInitialWorkplaces(saved);
      setPoiGroups(workplacesRowToDefaultPoiGroups(workplaces.data));

      const { data: housingRows, error: housingReadError } = await supabase!
        .from("housing_searches")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      if (cancelled) return;
      if (housingReadError) {
        setHousingError("Vos logements déjà testés n'ont pas pu être chargés. Rechargez la page.");
      } else {
        setHousingMarkers(
          (housingRows as HousingSearchRow[]).map((row) =>
            housingSearchRowToMarker(row, workplaces.data.updated_at)
          )
        );
      }
      setAccount("ready");
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (!session?.user.email) {
        router.replace("/login");
        return;
      }
      setUser({ id: session.user.id, email: session.user.email });
      hydrate(session.user.id);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        router.replace("/login");
      }
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, [router, loadAttempt]);

  useEffect(() => {
    if (poiGroups.length === 0 || !intersection) {
      // Reset POI list when filters cleared or zone unavailable; eslint-plugin-react-hooks v6 flags all state-setters in effect regardless of context.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPois([]);
      return;
    }
    let cancelled = false;
    // Clear prior errors before starting new fetch.
    setPoiError(null);
    fetchPois(poiBbox(intersection), poiGroups)
      .then((results) => {
        if (!cancelled) setPois(poisInZone(results, intersection));
      })
      .catch((err) => {
        if (!cancelled) {
          setPoiError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [poiGroups, intersection]);

  useEffect(() => {
    if (poiGroups.includes("sport")) return;
    // Reset the sport sub-filter once the Sport group itself is unchecked; eslint-plugin-react-hooks v6 flags all state-setters in effect regardless of context.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedSports([]);
  }, [poiGroups]);

  useEffect(() => {
    const available = sportsInZone(pois);
    // Drop any selected sport label that no longer exists among the loaded POIs
    // (e.g. the zone changed) so it can't silently reappear later if that label
    // resurfaces without the user re-picking it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedSports((prev) => {
      const pruned = prev.filter((s) => available.includes(s));
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [pois]);

  async function handleWorkplaceSubmit(inputs: SavedWorkplaces) {
    const [settings1, settings2] = travelSettings(inputs);
    const fetchZones = (address: string, { minutes, modes }: TravelSettings) =>
      Promise.all(modes.map((m) => fetchIsochrone(address, Number(minutes), m)));
    setWorkplaceError(null);
    setIsLoadingWorkplaces(true);
    try {
      const [results1, results2] = await Promise.all([
        fetchZones(inputs.address1, settings1),
        fetchZones(inputs.address2, settings2),
      ]);

      const polygon1 = computeUnion(results1.map((r) => r.isochrone.features[0]));
      const polygon2 = computeUnion(results2.map((r) => r.isochrone.features[0]));

      const computed = computeIntersection(polygon1, polygon2);

      const changedSince = (before: SavedWorkplaces | null) =>
        before !== null && travelInputsChanged(before, inputs);

      const { error: saveError } = await supabase!
        .from("workplaces")
        .upsert(savedToWorkplacesUpsert(inputs, user!.id, changedSince(savedInputs.current)));
      if (!saveError) savedInputs.current = inputs;
      const timesOutdated = changedSince(computedInputs.current);
      computedInputs.current = inputs;

      // Everything the map draws changes in one render, so it is fitted once,
      // with the panel already in its final position.
      setModes([settings1.modes, settings2.modes]);
      setWork1({ lat: results1[0].lat, lon: results1[0].lon, polygon: polygon1 });
      setWork2({ lat: results2[0].lat, lon: results2[0].lon, polygon: polygon2 });
      setResolved1(results1[0].resolved_address);
      setResolved2(results2[0].resolved_address);
      setIntersection(computed);
      setHousingMarkers((prev) => refreshHousing(prev, computed, timesOutdated));
      setFocus(null);
      if (!computed) {
        setWorkplaceError(
          settings1.minutes === settings2.minutes
            ? `Aucune zone commune atteignable en ${settings1.minutes} min depuis les deux lieux.`
            : `Aucune zone commune : ${settings1.minutes} min pour le lieu 1, ${settings2.minutes} min pour le lieu 2.`
        );
      } else if (saveError) {
        setWorkplaceError(
          "Zone calculée, mais vos lieux de travail n'ont pas pu être enregistrés. Relancez le calcul pour réessayer."
        );
      } else {
        foldPanelOverMap();
      }
    } catch (err) {
      setWorkplaceError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setIsLoadingWorkplaces(false);
    }
  }

  async function insertHousing(marker: HousingMarker): Promise<HousingMarker | null> {
    const { data } = await supabase!
      .from("housing_searches")
      .insert(markerToHousingSearchInsert(marker, user!.id))
      .select()
      .single();
    return data && housingSearchRowToMarker(data as HousingSearchRow);
  }

  // An update refused by row level security is not an error, it changes no row:
  // the updated row is asked for, and null means nothing was saved.
  async function updateHousing(id: string, changes: object): Promise<HousingMarker | null> {
    const { data } = await supabase!
      .from("housing_searches")
      .update(changes)
      .eq("id", id)
      .select()
      .maybeSingle();
    return data && housingSearchRowToMarker(data as HousingSearchRow);
  }

  // Tests a new housing, or an already tested one again to refresh its times.
  // Resolves to false when the times could not be computed.
  async function testHousing(address: string, outdated?: HousingMarker): Promise<boolean> {
    if (!work1 || !work2) {
      setHousingError("Calculez d'abord la zone commune avec vos deux lieux de travail.");
      return false;
    }
    setHousingError(null);
    setIsLoadingHousing(true);
    try {
      const result = await fetchHousing(address, work1, work2, modes);
      const marker = buildHousingMarker(result, intersection);
      const saved = outdated?.id
        ? await updateHousing(outdated.id, markerToRetestUpdate(marker))
        : await insertHousing(marker);
      if (!outdated) {
        setHousingMarkers((prev) => [...prev, saved ?? marker]);
      } else if (saved) {
        setHousingMarkers((prev) => prev.map((h) => (isSameHousing(h, outdated) ? saved : h)));
      }
      if (!saved) {
        setHousingError(
          outdated
            ? "Les nouveaux trajets n'ont pas pu être enregistrés. Réessayez."
            : "Ce logement est affiché mais n'est pas enregistré : il disparaîtra au rechargement de la page."
        );
      }
      return true;
    } catch (err) {
      setHousingError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
      return false;
    } finally {
      setIsLoadingHousing(false);
    }
  }

  async function handleSaveDetails(id: string, details: HousingDetails): Promise<boolean> {
    const saved = await updateHousing(id, detailsToHousingUpdate(details));
    if (!saved) return false;
    // Only the details: the status in the zone on screen can be more recent
    // than the saved one.
    setHousingMarkers((prev) =>
      prev.map((h) => (h.id === id ? { ...h, details: saved.details } : h))
    );
    return true;
  }

  const nearestSchools = useMemo(
    () =>
      housingMarkers.map((h) =>
        poiGroups.includes("education") ? nearestPoi([h.lon, h.lat], pois, "education") : null
      ),
    [housingMarkers, pois, poiGroups]
  );

  return (
    <div className="relative h-full">
      <IsochroneMap
        work1={work1}
        work2={work2}
        intersection={intersection}
        housingMarkers={housingMarkers}
        focus={focus}
        pois={pois}
        selectedSports={selectedSports}
        nearestSchools={nearestSchools}
      />

      {work1 && work2 && (
        <div className="absolute top-3 right-3 z-10 md:top-auto md:bottom-8">
          <MapLegend />
        </div>
      )}

      {account === "ready" && user ? (
        <Panel
          accountEmail={user.email}
          open={panelOpen}
          onOpenChange={setPanelOpen}
          foldedHint={intersection ? "Dépliez pour tester un logement dans cette zone" : undefined}
        >
          <WorkplaceForm
            onSubmit={handleWorkplaceSubmit}
            isLoading={isLoadingWorkplaces}
            resolved1={resolved1}
            resolved2={resolved2}
            error={workplaceError}
            initialWorkplaces={initialWorkplaces}
          />
          <PoiFilters
            selected={poiGroups}
            onChange={setPoiGroups}
            disabled={!intersection}
            error={poiError}
            pois={pois}
            selectedSports={selectedSports}
            onSportsChange={setSelectedSports}
          />
          <HousingForm
            onSubmit={testHousing}
            isLoading={isLoadingHousing}
            disabled={!work1 || !work2}
            error={housingError}
          />
          <HousingList
            items={housingMarkers}
            nearestSchools={nearestSchools}
            onRemove={handleRemoveHousing}
            onFocus={handleFocusHousing}
            onRecompute={(index) =>
              testHousing(housingMarkers[index].resolvedAddress, housingMarkers[index])
            }
            onSaveDetails={handleSaveDetails}
            hasZone={work1 !== null && work2 !== null}
            isLoading={isLoadingHousing}
          />
        </Panel>
      ) : (
        <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center rounded-t-xl bg-card p-6 shadow-floating md:inset-x-auto md:top-4 md:left-4 md:rounded-xl">
          {account === "error" ? (
            <div className="flex flex-col items-start gap-3">
              <p role="alert" className="text-sm text-foreground">
                Vos données n&apos;ont pas pu être chargées.
              </p>
              <Button
                onClick={() => {
                  setAccount("loading");
                  setLoadAttempt((n) => n + 1);
                }}
              >
                Réessayer
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          )}
        </div>
      )}
    </div>
  );
}
