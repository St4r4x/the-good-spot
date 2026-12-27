"use client";

import { AidsPages, isAsking } from "@/components/aids-pages";
import { HousingCards } from "@/components/housing-cards";
import type { Draft } from "@/components/housing-fields";
import { HousingForm } from "@/components/housing-form";
import { HousingList } from "@/components/housing-list";
import { HousingMenu } from "@/components/housing-menu";
import { HousingPlace } from "@/components/housing-place";
import { HousingSheet, type HousingSheetProps } from "@/components/housing-sheet";
import { HousingTopic } from "@/components/housing-topic";
import { ListingPlace } from "@/components/listing-place";
import { Logo } from "@/components/logo";
import { MapCredits } from "@/components/map/map-credits";
import { MapLegend } from "@/components/map/map-legend";
import { MyPlaces } from "@/components/my-places";
import { Notice, type NoticeContent } from "@/components/notice";
import { PoiFilters } from "@/components/poi-filters";
import { PoiTypes } from "@/components/poi-types";
import { PointedPlace, type Point } from "@/components/pointed-place";
import { Project } from "@/components/project";
import { SheetPanel } from "@/components/sheet-panel";
import { BottomNav, Tabs } from "@/components/space-nav";
import { SubPage } from "@/components/sub-page";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ViewLink } from "@/components/view-link";
import { WorkplaceForm } from "@/components/workplace-form";
import { ZoneReady } from "@/components/zone-ready";
import { ZoneStatus } from "@/components/zone-status";
import {
  answersToRow,
  rowToAnswers,
  type BuyerAnswers,
  type BuyerAnswersRow,
  type SavedAnswers,
} from "@/lib/buyer";
import { keepDraft } from "@/lib/buyer-memory";
import { ApiError, fetchHousing, fetchIsochrone, fetchPlace, type PoiGroup } from "@/lib/api";
import {
  centreOf,
  computeIntersection,
  computeUnion,
  isPointInPolygon,
  type PolygonFeature,
} from "@/lib/geo";
import { goalOf, isRented, type Goal } from "@/lib/goal";
import { isNearPlace, type HomePlace } from "@/lib/home-place";
import {
  buildHousingMarker,
  housingOrder,
  isTownOnly,
  refreshHousing,
  type HousingMarker,
  type HousingSort,
  type NewHousing,
} from "@/lib/housing";
import {
  HOUSING_STATUS_LABELS,
  type HousingDetails,
  type HousingStatus,
} from "@/lib/housing-details";
import { isSameListing, withListing, type Listing } from "@/lib/listing";
import {
  rowToMyPlace,
  type MyPlace,
  type MyPlaceDraft,
  type MyPlaceRow,
  type PlaceTrips,
} from "@/lib/my-places";
import { peopleOf } from "@/lib/people";
import {
  CLOSE_UP_ZOOM,
  filterBySport,
  knownGroups,
  nearestPlaces,
  type NearestPlace,
  shownPoiGroups,
  sportsInZone,
} from "@/lib/pois";
import { accountAccess } from "@/lib/profile";
import { housingToShare, share } from "@/lib/share";
import { receiveShared } from "@/lib/shared-listing";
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
import { useMedia } from "@/lib/use-media";
import { usePlaceTrips } from "@/lib/use-place-trips";
import { usePois } from "@/lib/use-pois";
import { isCalm } from "@/lib/use-touch";
import { useUntilMove } from "@/lib/use-until-move";
import { cn } from "@/lib/utils";
import { go, goInPlaceOf, goUp, isAt, isSheetOverMap, parentOf, useView, type View } from "@/lib/view";
import type { ShownPlace, WorkResult } from "@/components/map/isochrone-map";
import { Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

const IsochroneMap = dynamic(
  () => import("@/components/map/isochrone-map").then((m) => m.IsochroneMap),
  { ssr: false }
);

const NO_PLACES: MyPlace[] = [];
const NO_NEAREST: NearestPlace[] = [];
const NO_DRAFT: Draft = {};

const UNSAVED_STATUS = "Le statut n'a pas pu être enregistré. Réessayez.";
const NOT_FOUND = "Le calcul n'a pas retrouvé cette adresse. Choisissez-en une à côté.";
const PROBLEM = "Une erreur est survenue. Réessayez.";
const problemOf = (err: unknown) => (err instanceof ApiError ? err.message : PROBLEM);

// The aids are to buy: whoever rents has the screen before.
const withoutAids = (view: View): View =>
  ("topic" in view && view.topic === "aides") || ("page" in view && view.page === "aides")
    ? withoutAids(parentOf(view)!)
    : view;

// On a computer, the map and the test of an address are always there.
function shownView(asked: View, isDesktop: boolean): View {
  if (!isDesktop || (asked.space !== "map" && asked.space !== "test")) return asked;
  if (asked.space === "test" && asked.isPlacing) return asked;
  return { space: "homes", ...("home" in asked && { home: asked.home }) };
}

// Without a listing, there is nothing to place: the page was loaded again.
const withoutPlacing = (view: View): View =>
  view.space === "test" && view.isPlacing ? { space: "test" } : view;

// Where the person's own places are listed, with what goes wrong with them.
const isListingPlaces = (view: View) =>
  view.space === "project" ? !view.page : view.space === "homes" && view.topic === "lieux";

function limitsOf(search: SavedWorkplaces): [number, number] {
  const [settings1, settings2] = travelSettings(search);
  return [Number(settings1.minutes), Number(settings2.minutes)];
}

// Hidden but kept in place, so that a map or a list is found again as it was.
const hiddenIf = (isHidden: boolean) => ({ visibility: isHidden ? ("hidden" as const) : undefined });

const PAGE = "absolute inset-0 overflow-y-auto";
const FROM_PROJECT = { parent: { space: "project" } as const, parentLabel: "Notre projet" };
const CARD = "pointer-events-auto relative flex flex-col gap-3 rounded-xl bg-card p-4 shadow-floating";
const ALONE = `${CARD} mx-3`;

export function IsochroneApp() {
  const router = useRouter();
  const [work1, setWork1] = useState<WorkResult | null>(null);
  const [work2, setWork2] = useState<WorkResult | null>(null);
  // The search as last computed or, before that, as saved.
  const [search, setSearch] = useState<SavedWorkplaces | null>(null);
  const [intersection, setIntersection] = useState<PolygonFeature | null>(null);
  const [housingMarkers, setHousingMarkers] = useState<HousingMarker[]>([]);
  const [resolved1, setResolved1] = useState<string | null>(null);
  const [resolved2, setResolved2] = useState<string | null>(null);
  const [zoneError, setZoneError] = useState<string | null>(null);
  const [isUnsaved, setIsUnsaved] = useState(false);
  const [isEstimated, setIsEstimated] = useState(false);
  // The card that says so was closed.
  const [isReadyRead, setIsReadyRead] = useState(false);
  const [housingsError, setHousingsError] = useState<string | null>(null);
  const [isLoadingWorkplaces, setIsLoadingWorkplaces] = useState(false);
  // What was typed and not saved, by housing.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  // A new object each time, so that asking twice for the same one shows it again.
  const [shownPlace, setShownPlace] = useState<ShownPlace | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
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
  // Null when they could not be loaded.
  const [myPlaces, setMyPlaces] = useState<MyPlace[] | null>(NO_PLACES);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [buyerAnswers, setBuyerAnswers] = useState<SavedAnswers>("none");
  const [editedPlace, setEditedPlace] = useState<string | null>(null);
  // The one that has to be placed before it is tested, and what went wrong with the place it gives.
  const [placing, setPlacing] = useState<{ listing: Listing; problem: string | null } | null>(null);
  // The one whose listing was just read.
  const [toCheckId, setToCheckId] = useState<string | null>(null);
  const [placeFocus, setPlaceFocus] = useState<{ id: string; token: number } | null>(null);
  // Last search saved in the database. Differs from `search` when saving failed.
  const savedInputs = useRef<SavedWorkplaces | null>(null);
  // One status at a time: a slide and what takes it back follow each other.
  const savingStatus = useRef<Promise<unknown>>(Promise.resolve());
  const [sort, setSort] = useState<HousingSort>("gap");
  // The one whose menu is open.
  const [menuId, setMenuId] = useUntilMove<string>();
  const [notice, setNotice] = useUntilMove<NoticeContent>();
  // Where the map was pressed for a while.
  const [pointed, setPointed] = useUntilMove<Point>();
  // What shows behind the sheet while it is pulled.
  const [behind, setBehind] = useUntilMove<"map" | "homes">();

  const isDesktop = useMedia("(min-width: 768px)");
  // Wide enough for the list, a sheet and the map side by side.
  const isWide = useMedia("(min-width: 1280px)");
  const asked = useView();
  // What was on screen before: where to go on from when coming back.
  const [trail, setTrail] = useState<{ view: View; previous: View | null }>({
    view: asked,
    previous: null,
  });
  if (trail.view !== asked) setTrail({ view: asked, previous: trail.view });
  const known = placing ? asked : withoutPlacing(asked);
  const view = shownView(goal === "rent" ? withoutAids(known) : known, isDesktop);
  const housing =
    "home" in view ? housingMarkers.find(({ id }) => id === view.home) : undefined;
  const isSheetOpen = view.space === "homes" && housing !== undefined;
  // The one that came up from the map until it was in place.
  const [risenView, setRisenView] = useState<View | null>(null);
  const isRising =
    !isDesktop &&
    isSheetOpen &&
    !view.topic &&
    !view.isPlacing &&
    trail.previous?.space === "map" &&
    risenView !== asked &&
    !isCalm();
  const [isListUsed, setIsListUsed] = useState(false);
  if (view.space === "homes" && !isListUsed) setIsListUsed(true);

  async function handleRemoveHousing(id: string): Promise<boolean> {
    const { error } = await supabase!.from("housing_searches").delete().eq("id", id);
    if (error) return false;
    setHousingMarkers((prev) => prev.filter((h) => h.id !== id));
    go({ space: "homes" }, { replace: true });
    setNotice({ text: "Logement supprimé" });
    return true;
  }

  const handleZoom = useCallback((zoom: number) => setIsCloseUp(zoom >= CLOSE_UP_ZOOM), []);

  function handleChoose(id: string | null) {
    setPointed(null);
    // An empty spot closes what is over the map, one thing at a time.
    if (!id && pointed) return;
    if (isDesktop) {
      if (id) go({ space: "homes", home: id });
    } else if (id) {
      // One after the other, they are all one step away from the map.
      go({ space: "map", home: id }, { replace: view.space === "map" && view.home !== undefined });
    } else {
      goUp();
    }
  }

  function handleShowPlace(place: ShownPlace) {
    if (!isDesktop) go({ space: "map", home: place.housing.id });
    setShownPlace(place);
  }

  useEffect(() => {
    if (!supabase) {
      router.replace("/login");
      return;
    }
    let cancelled = false;
    // Kept before anything else: signing in, if needed, is on another page.
    const isShared = receiveShared();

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
      setGoal(goalOf(workplaces.data.goal));
      setPoiGroups(workplacesRowToDefaultPoiGroups(workplaces.data));
      if (housings.error) {
        setHousingsError("Vos logements déjà testés n'ont pas pu être chargés. Rechargez la page.");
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
      showZone(saved, saved);
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (!session?.user.email) {
        router.replace("/login");
        return;
      }
      // Not sooner: coming back from Google, the address holds the session until it is read.
      if (isShared) go({ space: "test" }, { replace: true });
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
    // showZone only calls setters and reads its arguments.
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

  // `previous` is the search the travel times on screen come from. Resolves to what went wrong,
  // if anything: two zones without any shared part are fine.
  async function computeZone(
    inputs: SavedWorkplaces,
    previous: SavedWorkplaces
  ): Promise<string | null> {
    const [settings1, settings2] = travelSettings(inputs);
    const fetchZones = (address: string, { minutes, modes, arriveAt }: TravelSettings) =>
      Promise.all(modes.map((m) => fetchIsochrone(address, Number(minutes), m, arriveAt)));
    setIsLoadingWorkplaces(true);
    try {
      const [results1, results2] = await Promise.all([
        fetchZones(inputs.address1, settings1),
        fetchZones(inputs.address2, settings2),
      ]);
      const polygon1 = computeUnion(results1.map((r) => r.isochrone.features[0]));
      const polygon2 = computeUnion(results2.map((r) => r.isochrone.features[0]));
      const computed = computeIntersection(polygon1, polygon2);

      // Everything the map draws changes in one render, so it is fitted once.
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
      setZoneError(null);
      return null;
    } catch (err) {
      return problemOf(err);
    } finally {
      setIsLoadingWorkplaces(false);
    }
  }

  async function showZone(inputs: SavedWorkplaces, previous: SavedWorkplaces): Promise<boolean> {
    const problem = await computeZone(inputs, previous);
    setZoneError(problem);
    return !problem;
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

  async function handleWorkplaceSubmit(inputs: SavedWorkplaces): Promise<string | null> {
    if (work1 && !zoneInputsChanged(search!, inputs)) {
      // Only first names: the zone on screen, and its daily limit, are spared.
      setSearch(inputs);
      goUp();
    } else {
      const problem = await computeZone(inputs, search!);
      if (problem) return problem;
      if (isDesktop) goUp();
      else go({ space: "map" }, { replace: true });
    }
    await saveSearch(inputs);
    return null;
  }

  async function handleTryDuration(duration: number) {
    const minutes = String(duration);
    const inputs = {
      ...search!,
      minutes,
      ...(search!.settings2 && { settings2: { ...search!.settings2, minutes } }),
    };
    if (await showZone(inputs, search!)) await saveSearch(inputs);
  }

  // Shown at once, and taken back when it cannot be saved.
  async function handleSaveGoal(next: Goal | null): Promise<boolean> {
    setGoal(next);
    const { error } = await supabase!
      .from("workplaces")
      .update({ goal: next })
      .eq("user_id", user!.id);
    if (error) setGoal(goal);
    return !error;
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

  async function insertHousing(marker: NewHousing): Promise<HousingMarker | null> {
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

  const computeTrips = async (address: string): Promise<NewHousing> =>
    buildHousingMarker(
      await fetchHousing(address, work1!, work2!, travelSettings(search!)),
      intersection,
      limitsOf(search!)
    );

  function openKnown(link: string): boolean {
    const known = housingMarkers.find(({ details }) => isSameListing(link, details.listingUrl));
    if (known) go({ space: "homes", home: known.id }, { replace: !isDesktop });
    return known !== undefined;
  }

  function askPlace(listing: Listing, problem: string | null) {
    setPlacing({ listing, problem });
    go({ space: "test", isPlacing: true });
  }

  // These two resolve to what went wrong, if anything. A place is what the address is known from.
  async function testHousing(
    address: string,
    listing: Listing | null,
    place: HomePlace | null = listing?.place ?? null
  ): Promise<string | null> {
    try {
      const tested = await computeTrips(address);
      if (place && !isNearPlace(tested, place)) return NOT_FOUND;
      const located = { ...tested, locationMeters: place && place.meters };
      const saved = await insertHousing(listing ? withListing(located, listing) : located);
      if (!saved) return "Ce logement n'a pas pu être enregistré. Réessayez.";
      setHousingMarkers((prev) => [...prev, saved]);
      if (listing && (listing.price ?? listing.surface) !== null) setToCheckId(saved.id);
      // In place of the page of the form, when it was on one.
      const sheet = { space: "homes", home: saved.id } as const;
      if (view.space === "test" && view.isPlacing) goInPlaceOf({ space: "test" }, sheet);
      else go(sheet, { replace: view.space === "test" });
      return null;
    } catch (err) {
      return problemOf(err);
    }
  }

  async function recomputeHousing(
    { id, resolvedAddress, locationMeters }: HousingMarker,
    place?: HomePlace
  ): Promise<string | null> {
    try {
      const tested = await computeTrips(place?.address ?? resolvedAddress);
      if (place && !isNearPlace(tested, place)) return NOT_FOUND;
      const saved = await updateHousing(
        id,
        markerToRetestUpdate({ ...tested, locationMeters: place ? place.meters : locationMeters })
      );
      if (!saved) return "Les nouveaux trajets n'ont pas pu être enregistrés. Réessayez.";
      setHousingMarkers((prev) => prev.map((h) => (h.id === id ? saved : h)));
      if (place) {
        if (isAt({ space: "homes", home: id, isPlacing: true })) await goUp();
        setNotice({ text: `${place.meters ? "Lieu précisé" : "Adresse exacte"}, trajets recalculés` });
      }
      return null;
    } catch (err) {
      return problemOf(err);
    }
  }

  async function handleSaveDetails(id: string, changes: Partial<HousingDetails>): Promise<boolean> {
    const saved = await updateHousing(id, detailsToHousingUpdate(changes));
    if (!saved) return false;
    // Only the details: the status in the zone on screen can be more recent
    // than the saved one.
    setHousingMarkers((prev) =>
      prev.map((h) => (h.id === id ? { ...h, details: saved.details } : h))
    );
    return true;
  }

  // Shown at once, and taken back when it cannot be saved.
  async function saveStatus(
    { id, details }: HousingMarker,
    status: HousingStatus | null
  ): Promise<boolean> {
    const show = (value: HousingStatus | null) =>
      setHousingMarkers((prev) =>
        prev.map((h) => (h.id === id ? { ...h, details: { ...h.details, status: value } } : h))
      );
    show(status);
    const saving = savingStatus.current.then(() =>
      updateHousing(id, detailsToHousingUpdate({ status }))
    );
    savingStatus.current = saving;
    const isSaved = (await saving) !== null;
    if (!isSaved) show(details.status);
    return isSaved;
  }

  function handleSlide(home: HousingMarker, status: HousingStatus | null) {
    const move = async (from: HousingMarker, to: HousingStatus | null) => {
      if (!(await saveStatus(from, to))) setNotice({ text: UNSAVED_STATUS });
    };
    setNotice({
      text:
        status === null
          ? "Remis dans la liste"
          : status === "rejected"
            ? "Logement écarté"
            : HOUSING_STATUS_LABELS[status],
      onUndo: () => move({ ...home, details: { ...home.details, status } }, home.details.status),
    });
    move(home, status);
  }

  async function handleShare(home: HousingMarker) {
    const outcome = await share(housingToShare(home, people, isRented(home.details, goal)));
    if (outcome === "copied") setNotice({ text: "Copié : collez-le dans un message" });
    if (outcome === "failed") setNotice({ text: "Le partage n'a pas fonctionné." });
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

  function handleSignOut() {
    keepDraft(user!.id, null);
    supabase!.auth.signOut();
  }

  // Resolves to what went wrong, if anything.
  async function handleSavePlace(
    { name, address, at }: MyPlaceDraft,
    place: MyPlace | null
  ): Promise<string | null> {
    let location;
    try {
      location = at ? { resolved_address: address, ...at } : await fetchPlace(address);
    } catch (err) {
      return problemOf(err);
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
    // The map shows where the address was understood to be, when it is in sight.
    if (isDesktop) setPlaceFocus({ id: saved.id, token: Date.now() });
    return null;
  }

  async function handleRemovePlace(place: MyPlace) {
    const { error } = await supabase!.from("my_places").delete().eq("id", place.id);
    if (error) {
      setPlacesError("Ce lieu n'a pas pu être supprimé. Réessayez.");
      // Where the message is, when the place was removed from the map.
      if (!isListingPlaces(view)) go({ space: "project" });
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

  const nearest = useMemo(
    () =>
      housing && !isTownOnly(housing)
        ? nearestPlaces(
            [housing.lon, housing.lat],
            filterBySport(around, selectedSports),
            knownGroups(poiGroups),
            within
          )
        : NO_NEAREST,
    [housing, around, selectedSports, poiGroups, within]
  );

  const people = useMemo(() => peopleOf(search ?? {}), [search]);
  const settings = useMemo(() => search && travelSettings(search), [search]);
  const limits = useMemo((): [number, number] => (search ? limitsOf(search) : [0, 0]), [search]);
  const hasZone = work1 !== null && work2 !== null;

  const { previous } = trail;
  const topic = view.space === "homes" ? view.topic : undefined;
  const step = "step" in view ? view.step : undefined;
  const isListShown = view.space === "homes" && !isSheetOpen;
  // Where to go on from in the list, unless it has just been removed.
  const closedId =
    isListShown && previous?.space === "homes"
      ? housingMarkers.find(({ id }) => id === previous.home)?.id
      : undefined;
  const isSameHousing = previous?.space === "homes" && previous.home === housing?.id;
  const closedTopic = isSameHousing ? previous.topic : undefined;
  const wasPlacing = isSameHousing && previous.isPlacing === true;
  const isTestPlacing = view.space === "test" && view.isPlacing === true;
  // Back from saying where the housing of a listing is, to give another one.
  const isFormNext = previous?.space === "test" && previous.isPlacing === true;

  const zoneCentre = useMemo(() => intersection && centreOf(intersection), [intersection]);
  const editPlaces = {
    places: myPlaces,
    error: placesError,
    near: zoneCentre,
    editing: editedPlace,
    onEditingChange: setEditedPlace,
    onSave: handleSavePlace,
    onRemove: handleRemovePlace,
  };
  const buyer = { userId: user?.id ?? "", answers: buyerAnswers, onSave: handleSaveAnswers };
  const isPlacing = isTestPlacing || (view.space === "homes" && view.isPlacing === true);
  const isQuestionShown =
    (topic === "aides" || (view.space === "project" && view.page === "aides")) &&
    isAsking(buyerAnswers, step);
  const sheet: HousingSheetProps | undefined = housing && {
    housing,
    draft: drafts[housing.id] ?? NO_DRAFT,
    onDraft: (update) =>
      setDrafts((prev) => ({ ...prev, [housing.id]: update(prev[housing.id] ?? NO_DRAFT) })),
    onSaveDetails: (changes) => handleSaveDetails(housing.id, changes),
    onSaveIsNew: (isNew) => handleSaveIsNew(housing.id, isNew),
    people,
    limits,
    hasZone,
    nearest,
    poiGroups,
    myPlaces,
    goal,
    answers: buyerAnswers,
    onRecompute: recomputeHousing,
    isToCheck: housing.id === toCheckId,
    onChecked: () => setToCheckId(null),
  };

  const placingProps = {
    zone: intersection,
    isInside: ({ lat, lon }: Point): [boolean, boolean] => [
      work1 !== null && isPointInPolygon([lon, lat], work1.polygon),
      work2 !== null && isPointInPolygon([lon, lat], work2.polygon),
    ],
    people,
  };
  const asksForAids = goal !== "rent" && buyerAnswers === "none";
  const zoneStatus = (className: string, ready: ReactNode) => (
    <ZoneStatus
      isComputing={isLoadingWorkplaces}
      error={zoneError}
      hasZone={hasZone}
      isShared={intersection !== null}
      isEstimated={isEstimated}
      isUnsaved={isUnsaved}
      hasHousings={housingMarkers.length > 0}
      people={people}
      limits={limits}
      onTryDuration={handleTryDuration}
      onCompute={() => showZone(search!, search!)}
      onSave={() => saveSearch(search!)}
      className={className}
      ready={ready}
    />
  );

  const isReady = account === "ready" && user && search && settings;
  // It says what the colours are, in place of the legend.
  const isReadyShown =
    !isDesktop && !housing && !isLoadingWorkplaces && !housingMarkers.length && !isReadyRead;
  const isMapCovered = !isDesktop && view.space !== "map" && behind !== "map" && !isRising;
  const menuHousing = housingMarkers.find(({ id }) => id === menuId);
  const closeNotice = useCallback(() => setNotice(null), [setNotice]);

  return (
    <div className="relative h-full overflow-clip">
      <h1 className="sr-only">Votre recherche</h1>
      <div
        style={hiddenIf(isMapCovered)}
        className={cn("absolute inset-x-0 top-0 md:bottom-0", isReady ? "bottom-(--bottom-nav)" : "bottom-0")}
      >
        <IsochroneMap
          work1={work1}
          work2={work2}
          intersection={intersection}
          housingMarkers={housingMarkers}
          chosen={housing?.id}
          onChoose={handleChoose}
          pointed={pointed}
          onPoint={(point) => intersection && setPointed(point)}
          shownPlace={shownPlace}
          myPlaces={myPlaces ?? NO_PLACES}
          placeFocus={placeFocus}
          onEditPlace={(place) => {
            setEditedPlace(place.id);
            if (!isListingPlaces(view)) go({ space: "project" });
          }}
          onRemovePlace={handleRemovePlace}
          pois={pois}
          selectedSports={selectedSports}
          people={people}
          onZoom={handleZoom}
        />
        {isReady && (
          <>
            <div
              data-map-top
              className={cn(
                "pointer-events-none absolute inset-x-0 top-3 flex flex-col gap-1.5 md:right-16 md:left-100",
                isSheetOpen && "xl:left-196"
              )}
            >
              <ViewLink
                to={{ space: "test" }}
                className="pointer-events-auto mx-3 flex h-13 items-center gap-2.5 rounded-xl bg-card px-3.5 text-muted-foreground shadow-floating focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:hidden"
              >
                <Search aria-hidden className="size-5 text-primary" />
                Lien ou adresse d&apos;une annonce
              </ViewLink>
              {intersection && (
                <PoiFilters
                  selected={poiGroups}
                  onChange={handlePoiGroupsChange}
                  error={poiError}
                  pois={pois}
                  selectedSports={selectedSports}
                  onSportsChange={setSelectedSports}
                />
              )}
            </div>
            <div
              data-map-panel
              className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-stretch gap-2 md:contents"
            >
              {intersection && !isReadyShown && !(isDesktop && pointed) && (
                <div className="pointer-events-auto mx-3 self-start md:absolute md:right-4 md:bottom-8 md:mx-0">
                  <MapLegend people={people} limits={limits} />
                </div>
              )}
              {pointed && hasZone && (
                <PointedPlace
                  key={`${pointed.lat} ${pointed.lon}`}
                  point={pointed}
                  isInside={placingProps.isInside(pointed)}
                  people={people}
                  onTest={(address) => testHousing(address, null)}
                  onClose={() => setPointed(null)}
                  className={cn(
                    ALONE,
                    "md:absolute md:bottom-8 md:left-100 md:w-80",
                    isSheetOpen && "xl:left-196"
                  )}
                />
              )}
              {!isDesktop &&
                !pointed &&
                (housing ? (
                  <HousingCards
                    housings={housingOrder(housingMarkers, sort).map((i) => housingMarkers[i])}
                    chosen={housing.id}
                    onChoose={handleChoose}
                    people={people}
                    limits={limits}
                    goal={goal}
                    className={CARD}
                  />
                ) : (
                  zoneStatus(
                    ALONE,
                    isReadyRead ? null : (
                      <ZoneReady
                        asksForAids={asksForAids}
                        overMap={{ people, limits, onClose: () => setIsReadyRead(true) }}
                      />
                    )
                  )
                ))}
              <MapCredits />
            </div>
          </>
        )}
      </div>

      {isReady ? (
        <>
          <section
            aria-label={view.space === "project" ? "Notre projet" : "Logements"}
            data-map-panel={isDesktop || undefined}
            style={hiddenIf(isSheetOpen ? !isWide && behind !== "homes" : view.space === "map")}
            className={cn(
              "absolute inset-x-0 top-0 z-10 flex flex-col bg-card md:inset-x-auto md:top-4 md:bottom-4 md:left-4 md:w-93 md:overflow-hidden md:rounded-xl md:shadow-floating",
              isQuestionShown || isPlacing ? "bottom-(--covered)" : "bottom-(--bottom-nav)"
            )}
          >
            {isDesktop && (
              <>
                <Logo className="shrink-0 px-5 pt-4 pb-1" />
                <Tabs shown={view.space} />
                {zoneStatus(
                  "flex shrink-0 flex-col gap-3 border-b border-border px-5 py-4",
                  <ZoneReady asksForAids={asksForAids} />
                )}
              </>
            )}
            <div className="relative min-h-0 flex-1">
              {isListUsed && (
                <div style={hiddenIf(view.space !== "homes")} className={PAGE}>
                  <HousingList
                    housings={housingMarkers}
                    error={housingsError}
                    people={people}
                    limits={limits}
                    hasZone={hasZone}
                    goal={goal}
                    answers={buyerAnswers}
                    sort={sort}
                    onSortChange={setSort}
                    onStatus={handleSlide}
                    onMenu={setMenuId}
                    isShown={isListShown}
                    openedId={isSheetOpen ? housing.id : undefined}
                    closedId={closedId}
                    takesFocus={isListShown && !closedId && !(isDesktop && isFormNext)}
                    onRecompute={recomputeHousing}
                    isBesideMap={isDesktop}
                  >
                    {isDesktop && intersection && (
                      <HousingForm
                        onSubmit={testHousing}
                        onKnown={openKnown}
                        onPlace={askPlace}
                        isPage={false}
                        takesFocus={isListShown && isFormNext}
                      />
                    )}
                  </HousingList>
                </div>
              )}
              {isTestPlacing && intersection && (
                <ListingPlace
                  {...placing!}
                  {...placingProps}
                  parent={{ space: "test" }}
                  onTest={(place) => testHousing(place.address, placing!.listing, place)}
                />
              )}
              {view.space === "test" && !(isTestPlacing && intersection) && (
                <div className={PAGE}>
                  <SubPage
                    parent={{ space: "homes" }}
                    parentLabel="Logements"
                    title="Tester un logement"
                    titleTakesFocus={!intersection}
                  >
                    {intersection ? (
                      <div className="pt-4">
                        <HousingForm
                          onSubmit={testHousing}
                          onKnown={openKnown}
                          onPlace={askPlace}
                          isPage
                        />
                      </div>
                    ) : (
                      zoneStatus("flex flex-col gap-3 pt-4", null)
                    )}
                  </SubPage>
                </div>
              )}
              {view.space === "project" && (
                <div key={view.page} className={PAGE}>
                  {!view.page && (
                    <Project
                      goal={goal}
                      onSaveGoal={handleSaveGoal}
                      email={user.email}
                      people={people}
                      addresses={[resolved1 ?? search.address1, resolved2 ?? search.address2]}
                      settings={settings}
                      answers={buyerAnswers}
                      poiGroups={poiGroups}
                      myPlaces={<MyPlaces {...editPlaces} />}
                      onSignOut={handleSignOut}
                    />
                  )}
                  {view.page === "trajets" && (
                    <SubPage {...FROM_PROJECT} title="Nos trajets">
                      <WorkplaceForm
                        onSubmit={handleWorkplaceSubmit}
                        onCancel={goUp}
                        isBusy={isLoadingWorkplaces}
                        resolved={[resolved1, resolved2]}
                        initialWorkplaces={search}
                      />
                    </SubPage>
                  )}
                  {view.page === "aides" && (
                    <AidsPages
                      base={{ space: "project", page: "aides" }}
                      step={step}
                      parentLabel={FROM_PROJECT.parentLabel}
                      lastLabel="Enregistrer"
                      buyer={buyer}
                    />
                  )}
                  {view.page === "autour" && (
                    <SubPage {...FROM_PROJECT} title="Ce qui compte autour">
                      <p className="pt-1 pb-5 text-sm text-muted-foreground">
                        Ces lieux s&apos;affichent sur la carte, et chaque logement donne la distance au
                        plus proche.
                      </p>
                      <PoiTypes selected={poiGroups} onChange={handlePoiGroupsChange} />
                    </SubPage>
                  )}
                </div>
              )}
            </div>
          </section>
          {isSheetOpen && sheet && (
            <SheetPanel
              // Each one starts at the top.
              key={`${housing.id} ${topic} ${isPlacing}`}
              isPullable={!isDesktop && !topic && !isPlacing}
              isRising={isRising}
              onRisen={() => setRisenView(asked)}
              onPull={(isPulled) => setBehind(isPulled ? (isSheetOverMap() ? "map" : "homes") : null)}
              isDocked={isDesktop}
              className={cn(
                "absolute inset-x-0 top-0 z-10 overflow-y-auto bg-card md:inset-x-auto md:top-4 md:bottom-auto md:left-4 md:max-h-[calc(100%-2rem)] md:w-93 md:rounded-xl md:shadow-floating xl:left-100",
                isQuestionShown || isPlacing ? "bottom-(--covered)" : "bottom-(--bottom-nav)",
                // The map in it takes all the height there is.
                isPlacing && hasZone && "md:bottom-4"
              )}
            >
              {isPlacing ? (
                hasZone ? (
                  <HousingPlace {...placingProps} housing={housing} onRecompute={recomputeHousing} />
                ) : (
                  <SubPage
                    parent={{ space: "homes", home: housing.id }}
                    parentLabel="Fiche"
                    title="Où est-il exactement ?"
                  >
                    {zoneStatus("flex flex-col gap-3 pt-4", null)}
                  </SubPage>
                )
              ) : topic ? (
                <HousingTopic
                  topic={topic}
                  step={step}
                  sheet={sheet}
                  buyer={buyer}
                  myPlaces={editPlaces}
                  onTypesChange={handlePoiGroupsChange}
                  onShowPlace={handleShowPlace}
                />
              ) : (
                <HousingSheet
                  {...sheet}
                  closedTopic={closedTopic}
                  wasPlacing={wasPlacing}
                  onShare={() => handleShare(housing)}
                  onRemove={() => handleRemoveHousing(housing.id)}
                />
              )}
            </SheetPanel>
          )}
          <HousingMenu
            housing={menuHousing}
            people={people}
            limits={limits}
            goal={goal}
            to={{ space: isDesktop ? "homes" : "map", home: menuId ?? undefined }}
            onStatus={(status) => saveStatus(menuHousing!, status)}
            onShare={() => handleShare(menuHousing!)}
            onRemove={() => handleRemoveHousing(menuHousing!.id)}
            onClose={() => setMenuId(null)}
          />
          {!isDesktop && !isQuestionShown && !isPlacing && <BottomNav shown={view.space} />}
          <Notice notice={notice} onClose={closeNotice} />
        </>
      ) : (
        <div className="absolute inset-x-0 bottom-0 z-10 rounded-t-2xl bg-card p-6 pb-[calc(--spacing(6)+var(--covered))] shadow-floating md:inset-x-auto md:top-4 md:bottom-auto md:left-4 md:w-93 md:rounded-xl">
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
