"use client";

import { HousingForm } from "@/components/housing-form";
import { HousingList } from "@/components/housing-list";
import { MapLegend } from "@/components/map/map-legend";
import { MyPlaces } from "@/components/my-places";
import { NoSharedZone } from "@/components/no-shared-zone";
import { Panel } from "@/components/panel";
import { PoiFilters } from "@/components/poi-filters";
import { SearchSummary } from "@/components/search-summary";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { WorkplaceForm } from "@/components/workplace-form";
import {
  answersToRow,
  rowToAnswers,
  type BuyerAnswers,
  type BuyerAnswersRow,
  type SavedAnswers,
} from "@/lib/buyer";
import { ApiError, fetchHousing, fetchIsochrone, fetchPlace, type PoiGroup } from "@/lib/api";
import { computeIntersection, computeUnion, type PolygonFeature } from "@/lib/geo";
import { buildHousingMarker, refreshHousing } from "@/lib/housing";
import type { HousingDetails } from "@/lib/housing-details";
import { rowToMyPlace, type MyPlace, type MyPlaceRow, type PlaceTrips } from "@/lib/my-places";
import { peopleOf } from "@/lib/people";
import {
  CLOSE_UP_ZOOM,
  filterBySport,
  knownGroups,
  nearestPlaces,
  shownPoiGroups,
  sportsInZone,
} from "@/lib/pois";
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
  zoneInputsChanged,
  workplacesRowToDefaultPoiGroups,
  workplacesRowToSaved,
  type HousingSearchRow,
  type SavedWorkplaces,
  type TravelSettings,
} from "@/lib/sync";
import { usePlaceTrips } from "@/lib/use-place-trips";
import { usePois } from "@/lib/use-pois";
import type { HousingMarker, ShownPlace, WorkResult } from "@/components/map/isochrone-map";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const IsochroneMap = dynamic(
  () => import("@/components/map/isochrone-map").then((m) => m.IsochroneMap),
  { ssr: false }
);

const NO_PLACES: MyPlace[] = [];

// Below this width the panel is a bottom sheet that covers the map.
function isPanelBesideMap(): boolean {
  return window.matchMedia?.("(min-width: 768px)").matches ?? false;
}

function limitsOf(search: SavedWorkplaces): [number, number] {
  const [settings1, settings2] = travelSettings(search);
  return [Number(settings1.minutes), Number(settings2.minutes)];
}

// A housing that could not be saved has no id.
function isSameHousing(a: HousingMarker, b: HousingMarker): boolean {
  return a.id ? a.id === b.id : a === b;
}

export function IsochroneApp() {
  const router = useRouter();
  const [work1, setWork1] = useState<WorkResult | null>(null);
  const [work2, setWork2] = useState<WorkResult | null>(null);
  // The search as last computed or, before that, as saved.
  const [search, setSearch] = useState<SavedWorkplaces | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [intersection, setIntersection] = useState<PolygonFeature | null>(null);
  const [housingMarkers, setHousingMarkers] = useState<HousingMarker[]>([]);
  const [resolved1, setResolved1] = useState<string | null>(null);
  const [resolved2, setResolved2] = useState<string | null>(null);
  const [workplaceError, setWorkplaceError] = useState<string | null>(null);
  const [isUnsaved, setIsUnsaved] = useState(false);
  const [isEstimated, setIsEstimated] = useState(false);
  const [housingError, setHousingError] = useState<string | null>(null);
  const [isLoadingWorkplaces, setIsLoadingWorkplaces] = useState(false);
  const [isLoadingHousing, setIsLoadingHousing] = useState(false);
  const [focus, setFocus] = useState<{ index: number; token: number } | null>(null);
  // A new object each time, so that asking twice for the same one shows it again.
  const [shownPlace, setShownPlace] = useState<ShownPlace | null>(null);
  const [poiGroups, setPoiGroups] = useState<PoiGroup[]>([]);
  const [isCloseUp, setIsCloseUp] = useState(false);
  const {
    pois,
    around,
    within,
    error: poiError,
  } = usePois(intersection, shownPoiGroups(poiGroups, isCloseUp));
  const [selectedSports, setSelectedSports] = useState<string[]>([]);
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [account, setAccount] = useState<"loading" | "ready" | "error">("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Only matters on mobile, where the list would cover the map.
  const [isListOpen, setIsListOpen] = useState(false);
  // Null when they could not be loaded.
  const [myPlaces, setMyPlaces] = useState<MyPlace[] | null>(NO_PLACES);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [buyerAnswers, setBuyerAnswers] = useState<SavedAnswers>("none");
  const [isPlacesListOpen, setIsPlacesListOpen] = useState(false);
  const [editedPlace, setEditedPlace] = useState<string | null>(null);
  const [placeFocus, setPlaceFocus] = useState<{ id: string; token: number } | null>(null);
  // Last search saved in the database. Differs from `search` when saving failed.
  const savedInputs = useRef<SavedWorkplaces | null>(null);

  function foldPanelOverMap() {
    if (!isPanelBesideMap()) setIsListOpen(false);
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

  const handleZoom = useCallback((zoom: number) => setIsCloseUp(zoom >= CLOSE_UP_ZOOM), []);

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
      const [profile, workplaces, housings, places, answers] = await Promise.all([
        supabase!.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
        supabase!.from("workplaces").select("*").eq("user_id", userId).maybeSingle(),
        supabase!
          .from("housing_searches")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true }),
        supabase!
          .from("my_places")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true }),
        supabase!.from("buyer_answers").select("*").eq("user_id", userId).maybeSingle(),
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
      setSearch(saved);
      setPoiGroups(workplacesRowToDefaultPoiGroups(workplaces.data));
      if (housings.error) {
        setHousingError("Vos logements déjà testés n'ont pas pu être chargés. Rechargez la page.");
      } else {
        setHousingMarkers(
          (housings.data as HousingSearchRow[]).map((row) =>
            housingSearchRowToMarker(row, workplaces.data.updated_at)
          )
        );
      }
      if (places.error) {
        setMyPlaces(null);
        setPlacesError("Vos lieux n'ont pas pu être chargés. Rechargez la page.");
      } else {
        setMyPlaces(((places.data ?? []) as MyPlaceRow[]).map(rowToMyPlace));
      }
      if (answers.error) setBuyerAnswers("error");
      else setBuyerAnswers(answers.data ? rowToAnswers(answers.data as BuyerAnswersRow) : "none");
      setAccount("ready");
      computeZone(saved, saved);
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
    // computeZone only calls setters and reads its arguments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, loadAttempt]);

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

  // `previous` is the search the travel times on screen come from. Returns
  // whether a zone could be computed, even without any shared part.
  async function computeZone(inputs: SavedWorkplaces, previous: SavedWorkplaces): Promise<boolean> {
    const [settings1, settings2] = travelSettings(inputs);
    const fetchZones = (address: string, { minutes, modes, arriveAt }: TravelSettings) =>
      Promise.all(modes.map((m) => fetchIsochrone(address, Number(minutes), m, arriveAt)));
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

      // Everything the map draws changes in one render, so it is fitted once,
      // with the panel already in its final position.
      setSearch(inputs);
      setWork1({ lat: results1[0].lat, lon: results1[0].lon, polygon: polygon1 });
      setWork2({ lat: results2[0].lat, lon: results2[0].lon, polygon: polygon2 });
      setResolved1(results1[0].resolved_address);
      setResolved2(results2[0].resolved_address);
      setIntersection(computed);
      setIsEstimated([...results1, ...results2].some((r) => r.estimated));
      setHousingMarkers((prev) =>
        refreshHousing(prev, computed, limitsOf(inputs), travelInputsChanged(previous, inputs))
      );
      setFocus(null);
      setIsEditing(false);
      foldPanelOverMap();
      return true;
    } catch (err) {
      setWorkplaceError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
      // The form is where an address or a duration can be corrected.
      setIsEditing(true);
      return false;
    } finally {
      setIsLoadingWorkplaces(false);
    }
  }

  async function saveSearch(inputs: SavedWorkplaces) {
    const changed =
      savedInputs.current !== null && travelInputsChanged(savedInputs.current, inputs);
    const { error } = await supabase!
      .from("workplaces")
      .upsert(savedToWorkplacesUpsert(inputs, user!.id, changed));
    if (!error) savedInputs.current = inputs;
    setIsUnsaved(error !== null);
  }

  async function handleWorkplaceSubmit(inputs: SavedWorkplaces) {
    if (work1 && !zoneInputsChanged(search!, inputs)) {
      // Only first names: the zone on screen, and its daily limit, are spared.
      setSearch(inputs);
      setIsEditing(false);
      setWorkplaceError(null);
      foldPanelOverMap();
    } else if (!(await computeZone(inputs, search!))) {
      return;
    }
    await saveSearch(inputs);
  }

  function handleTryDuration(duration: number) {
    const minutes = String(duration);
    handleWorkplaceSubmit({
      ...search!,
      minutes,
      ...(search!.settings2 && { settings2: { ...search!.settings2, minutes } }),
    });
  }

  // Remembered as the filters to start with next time. Not worth an error
  // message when it fails.
  async function handlePoiGroupsChange(groups: PoiGroup[]) {
    setPoiGroups(groups);
    await supabase!
      .from("workplaces")
      .update({ default_poi_groups: groups })
      .eq("user_id", user!.id);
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
    if (!work1 || !work2 || !search) return false;
    setHousingError(null);
    setIsLoadingHousing(true);
    try {
      const result = await fetchHousing(address, work1, work2, travelSettings(search));
      const marker = buildHousingMarker(result, intersection, limitsOf(search));
      const saved = outdated?.id
        ? await updateHousing(outdated.id, markerToRetestUpdate(marker))
        : await insertHousing(marker);
      if (!outdated) {
        setHousingMarkers((prev) => [...prev, saved ?? marker]);
        setIsListOpen(true);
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

  // Shown at once, and taken back when it cannot be saved.
  async function handleSaveIsNew(id: string, isNew: boolean): Promise<boolean> {
    const show = (value: boolean) =>
      setHousingMarkers((prev) => prev.map((h) => (h.id === id ? { ...h, isNew: value } : h)));
    show(isNew);
    const isSaved = (await updateHousing(id, { is_new: isNew })) !== null;
    if (!isSaved) show(!isNew);
    return isSaved;
  }

  async function handleSaveAnswers(answers: BuyerAnswers | null): Promise<boolean> {
    const table = supabase!.from("buyer_answers");
    const { error } = await (answers
      ? table.upsert(answersToRow(answers, user!.id))
      : table.delete().eq("user_id", user!.id));
    if (!error) setBuyerAnswers(answers ?? "none");
    return !error;
  }

  // Resolves to what went wrong, if anything.
  async function handleSavePlace(
    name: string,
    address: string,
    place: MyPlace | null
  ): Promise<string | null> {
    let location;
    try {
      // A new name alone does not need the address to be found again.
      location =
        place?.address === address
          ? { resolved_address: address, lat: place.lat, lon: place.lon }
          : await fetchPlace(address);
    } catch (err) {
      return err instanceof ApiError ? err.message : "Une erreur est survenue.";
    }
    const { resolved_address, lat, lon } = location;
    const values = { name, resolved_address, lat, lon };
    const table = supabase!.from("my_places");
    const { data } = await (place
      ? table.update(values).eq("id", place.id)
      : table.insert({ user_id: user!.id, ...values })
    )
      .select()
      .maybeSingle();
    if (!data) return "Ce lieu n'a pas pu être enregistré. Réessayez.";
    const saved = rowToMyPlace(data as MyPlaceRow);
    setMyPlaces((prev) =>
      place ? prev!.map((p) => (p.id === saved.id ? saved : p)) : [...prev!, saved]
    );
    setPlacesError(null);
    setEditedPlace(null);
    // The map shows where the address was understood to be.
    setIsPlacesListOpen(false);
    foldPanelOverMap();
    setPlaceFocus({ id: saved.id, token: Date.now() });
    return null;
  }

  async function handleRemovePlace(place: MyPlace) {
    const { error } = await supabase!.from("my_places").delete().eq("id", place.id);
    if (error) {
      setPlacesError("Ce lieu n'a pas pu être supprimé. Réessayez.");
      // Where the message is, when the place was removed from the map.
      setIsPlacesListOpen(true);
      return;
    }
    setPlacesError(null);
    setMyPlaces((prev) => prev!.filter((p) => p.id !== place.id));
  }

  const handlePlaceTrips = useCallback((housingId: string, placeTrips: PlaceTrips) => {
    setHousingMarkers((prev) => prev.map((h) => (h.id === housingId ? { ...h, placeTrips } : h)));
    // Not worth an error message when it fails: they are computed again next time.
    supabase!
      .from("housing_searches")
      .update({ place_trips: placeTrips })
      .eq("id", housingId)
      .then(() => {});
  }, []);
  usePlaceTrips(housingMarkers, myPlaces ?? NO_PLACES, handlePlaceTrips);

  const nearest = useMemo(() => {
    const places = filterBySport(around, selectedSports);
    const groups = knownGroups(poiGroups);
    return housingMarkers.map((h) => nearestPlaces([h.lon, h.lat], places, groups, within));
  }, [housingMarkers, around, selectedSports, poiGroups, within]);

  const people = useMemo(() => peopleOf(search ?? {}), [search]);
  const settings = useMemo(() => search && travelSettings(search), [search]);
  const limits = useMemo((): [number, number] => (search ? limitsOf(search) : [0, 0]), [search]);
  const hasZone = work1 !== null && work2 !== null;

  return (
    <div className="relative h-full">
      <h1 className="sr-only">Votre carte</h1>
      <IsochroneMap
        work1={work1}
        work2={work2}
        intersection={intersection}
        housingMarkers={housingMarkers}
        focus={focus}
        shownPlace={shownPlace}
        // Without a shared zone, the list where they are changed is not there.
        myPlaces={(intersection && myPlaces) ?? NO_PLACES}
        placeFocus={placeFocus}
        onEditPlace={(place) => {
          setEditedPlace(place.id);
          setIsPlacesListOpen(true);
        }}
        onRemovePlace={handleRemovePlace}
        pois={pois}
        selectedSports={selectedSports}
        nearest={nearest}
        people={people}
        limits={limits}
        onZoom={handleZoom}
      />

      {intersection && (
        <>
          <div
            data-map-top
            className="pointer-events-none absolute inset-x-0 top-20 z-10 md:top-4 md:right-16 md:left-[412px]"
          >
            <PoiFilters
              selected={poiGroups}
              onChange={handlePoiGroupsChange}
              error={poiError}
              pois={pois}
              selectedSports={selectedSports}
              onSportsChange={setSelectedSports}
              isListOpen={isPlacesListOpen}
              onListOpenChange={(isOpen) => {
                setIsPlacesListOpen(isOpen);
                if (!isOpen) setEditedPlace(null);
              }}
              myPlaces={
                <MyPlaces
                  places={myPlaces}
                  error={placesError}
                  editing={editedPlace}
                  onEditingChange={setEditedPlace}
                  onSave={handleSavePlace}
                  onRemove={handleRemovePlace}
                />
              }
            />
          </div>
          <div className="absolute right-4 bottom-8 z-10 hidden rounded-lg bg-card px-3 py-2 shadow-floating md:block">
            <MapLegend people={people} limits={limits} />
          </div>
        </>
      )}

      {account === "ready" && user && search && settings ? (
        <Panel
          accountEmail={user.email}
          summary={
            isEditing ? null : (
              <SearchSummary
                people={people}
                addresses={[resolved1 ?? search.address1, resolved2 ?? search.address2]}
                settings={settings}
              />
            )
          }
          onEdit={() => setIsEditing(true)}
          isEditDisabled={isLoadingWorkplaces}
        >
          {isEditing ? (
            <WorkplaceForm
              onSubmit={handleWorkplaceSubmit}
              onCancel={
                hasZone
                  ? () => {
                      setIsEditing(false);
                      setWorkplaceError(null);
                    }
                  : undefined
              }
              isLoading={isLoadingWorkplaces}
              resolved={[resolved1, resolved2]}
              error={workplaceError}
              initialWorkplaces={search}
            />
          ) : isLoadingWorkplaces ? (
            <p role="status" className="flex items-center gap-3 p-4 text-sm font-semibold">
              <Spinner />
              Calcul de votre zone commune…
            </p>
          ) : (
            hasZone && (
              <>
                {intersection ? (
                  housingMarkers.length === 0 && (
                    <div role="status" className="px-4 pt-4">
                      <h2 className="font-heading text-xl font-bold text-balance">
                        Votre zone commune est prête
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Testez l&apos;adresse d&apos;une annonce pour voir vos deux trajets.
                      </p>
                    </div>
                  )
                ) : (
                  <NoSharedZone
                    people={people}
                    limits={limits}
                    onTryDuration={handleTryDuration}
                    onEdit={() => setIsEditing(true)}
                  />
                )}
                {isUnsaved && (
                  <div role="alert" className="flex items-center gap-2 px-4 pt-3 text-sm text-destructive">
                    <p className="flex-1">Votre recherche n&apos;a pas pu être enregistrée.</p>
                    <Button type="button" variant="outline" onClick={() => saveSearch(search)}>
                      Réessayer
                    </Button>
                  </div>
                )}
                {isEstimated && (
                  <div role="status" className="flex items-center gap-2 px-4 pt-3 text-sm text-muted-foreground">
                    <p className="flex-1">
                      Les horaires des transports ne répondent pas : zone estimée.
                    </p>
                    <Button type="button" variant="outline" onClick={() => computeZone(search, search)}>
                      Réessayer
                    </Button>
                  </div>
                )}
                {intersection && (
                  <div className="px-4 pt-3 md:hidden">
                    <MapLegend people={people} limits={limits} />
                  </div>
                )}
                {intersection && <HousingForm onSubmit={testHousing} isLoading={isLoadingHousing} />}
              </>
            )
          )}
          {housingError && (
            <p role="alert" className="px-4 pt-1 pb-3 text-sm text-destructive">
              {housingError}
            </p>
          )}
          <HousingList
            items={housingMarkers}
            nearest={nearest}
            myPlaces={myPlaces ?? NO_PLACES}
            people={people}
            limits={limits}
            open={isListOpen}
            onOpenChange={setIsListOpen}
            onRemove={handleRemoveHousing}
            onFocus={handleFocusHousing}
            onShowPlace={(place) => {
              foldPanelOverMap();
              setShownPlace(place);
            }}
            onRecompute={(index) =>
              testHousing(housingMarkers[index].resolvedAddress, housingMarkers[index])
            }
            onSaveDetails={handleSaveDetails}
            onSaveIsNew={handleSaveIsNew}
            buyer={{ answers: buyerAnswers, onSave: handleSaveAnswers }}
            hasZone={hasZone}
            isLoading={isLoadingHousing}
          />
        </Panel>
      ) : (
        <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-2xl bg-card p-6 shadow-floating md:inset-x-auto md:top-4 md:bottom-auto md:left-4 md:w-[380px] md:rounded-xl">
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
            <p role="status" className="flex items-center gap-3 text-sm font-semibold">
              <Spinner />
              Chargement…
            </p>
          )}
        </div>
      )}
    </div>
  );
}
