// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { IsochroneApp } from "./isochrone-app";
import type { IsochroneMap } from "./map/isochrone-map";
import type { PlaceMapProps } from "./map/place-map";
import { searchPlaces } from "@/lib/places";
import type { Outline } from "@/lib/pois";
import { go } from "@/lib/view";
import { drag } from "./touch-fixtures";

type Result = { data?: unknown; error: { message: string } | null };

const { router, db, map, placeMap } = vi.hoisted(() => ({
  // What the map was last asked to show.
  map: { props: {} as ComponentProps<typeof IsochroneMap> },
  placeMap: { props: {} as PlaceMapProps },
  router: { push: vi.fn(), replace: vi.fn() },
  db: {
    responses: {} as Record<string, unknown>,
    sent: [] as { table: string; op: string; payload?: unknown; id?: unknown }[],
    // Its address then holds the session.
    isBackFromGoogle: false,
  },
}));

vi.mock("@/lib/places", () => ({
  fromFiles: async () => [],
  placesDate: async () => "2026-12-02",
  loadPlacesFile: async (name: string) => {
    if (name !== "zones") throw new Error(`${name}.json: HTTP 404`);
    return { "92": { "ville sur lac": "A" } };
  },
  searchPlaces: vi.fn(async () => ({ pois: [], within: null, partial: false })),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/dynamic", () => ({
  default: () => (props: typeof map.props | PlaceMapProps) => {
    if ("aim" in props) placeMap.props = props;
    else map.props = props;
    return null;
  },
}));

// Like the real supabase-js query builder, this one is lazy: nothing is
// "sent" until the builder is awaited (.then is called). A forgotten await
// therefore shows up here as a request that never happened.
vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => {
        // As the real one does, once it has read the session that Google sent back.
        if (db.isBackFromGoogle) {
          db.isBackFromGoogle = false;
          await Promise.resolve();
          window.location.hash = "";
        }
        return { data: { session: { user: { id: "u1", email: "a@b.fr" }, access_token: "t" } } };
      },
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: (table: string) => {
      const request: { table: string; op: string; payload?: unknown; id?: unknown } = {
        table,
        op: "select",
      };
      const builder = {
        select: () => builder,
        order: () => builder,
        single: () => builder,
        maybeSingle: () => builder,
        eq: (_column: string, value: unknown) => {
          request.id = value;
          return builder;
        },
        insert: (payload: unknown) => Object.assign(request, { op: "insert", payload }) && builder,
        upsert: (payload: unknown) => Object.assign(request, { op: "upsert", payload }) && builder,
        update: (payload: unknown) => Object.assign(request, { op: "update", payload }) && builder,
        delete: () => Object.assign(request, { op: "delete" }) && builder,
        then: (resolve: (r: Result) => unknown) => {
          db.sent.push(request);
          const response = db.responses[`${table}.${request.op}`] as Result | undefined;
          return Promise.resolve(response ?? { data: null, error: null }).then(resolve);
        },
      };
      return builder;
    },
  },
}));

const housingRow = (id: string, address: string, lon: number, minutes2 = 25) => ({
  id,
  user_id: "u1",
  resolved_address: address,
  lat: 48.87,
  lon,
  in_zone: false,
  time_to_work1_minutes: 20,
  time_to_work2_minutes: minutes2,
  created_at: "2026-08-02T00:00:00Z",
});

const square = {
  type: "Feature",
  properties: {},
  geometry: {
    type: "Polygon",
    coordinates: [[[2.3, 48.85], [2.36, 48.85], [2.36, 48.89], [2.3, 48.89], [2.3, 48.85]]],
  },
};

const failure = { data: null, error: { message: "boom" } };

const placeRow = (over = {}) => ({
  id: "p1",
  user_id: "u1",
  name: "Piscine",
  resolved_address: "1 Rue du Bassin",
  lat: 48.9,
  lon: 2.35,
  created_at: "2026-08-02T00:00:00Z",
  ...over,
});

// 12 minutes on foot from the first home, 25 by public transport from the others.
const tripsAnswer = (params: URLSearchParams) =>
  params.get("homes")!.split(";").flatMap((_, home) =>
    params.get("places")!.split(";").map((_, place) => ({
      home,
      place,
      trip: home === 0 ? { minutes: 12, mode: "walk" } : { minutes: 25, mode: "transit" },
    }))
  );

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, "", "/app/");
  router.replace.mockClear();
  db.sent = [];
  db.isBackFromGoogle = false;
  db.responses = {
    "profiles.select": { data: { user_id: "u1", first_name: "Léa" }, error: null },
    "workplaces.select": {
      data: {
        user_id: "u1",
        address1: "1 rue A",
        address2: "2 rue B",
        minutes: 30,
        modes: ["transit"],
        default_poi_groups: [],
        updated_at: "2026-08-01T00:00:00Z",
      },
      error: null,
    },
    "housing_searches.select": {
      data: [housingRow("h1", "Logement A", 2.33), housingRow("h2", "Logement B", 3, 33)],
      error: null,
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes("bienici.com")
          ? { price: 420000, surfaceArea: 58, newProperty: true, city: "Ville-sur-Lac", blurInfo: { type: "disk", radius: 50, position: { lat: 48.87, lon: 2.33 } } }
          : url.includes("/geocodage/reverse")
          ? { features: [{ geometry: { coordinates: [2.3301, 48.8701] }, properties: { type: "housenumber", name: "7 Rue du Lac", postcode: "92999", city: "Ville-sur-Lac", citycode: "92999", distance: 13 } }] }
          : url.includes("/transit-idf.json")
          ? { lines: [], stations: [] }
          : url.includes("index=poi")
          ? { features: [] }
          : url.includes("/geocodage/search")
          ? { features: [{ geometry: { coordinates: [2.33, 48.87] }, properties: { type: "municipality", name: "Ville-sur-Lac", city: "Ville-sur-Lac", postcode: "92999", citycode: "92999", score: 0.9 } }] }
          : url.includes("/wfs/")
          ? { features: [] }
          : url.includes("/api/place")
          ? { resolved_address: "1 Rue du Bassin", lat: 48.9, lon: 2.35 }
          : url.includes("/api/trips")
          ? { trips: tripsAnswer(new URL(url, "http://x").searchParams) }
          : url.includes("/api/zone")
          ? { resolved_address: "Résolue", lat: 48.87, lon: 2.32, isochrone: { features: [square] }, estimated: false }
          : {
              resolved_address: "Logement C",
              lat: 48.87,
              lon: 2.33,
              time_to_work1_minutes: 12,
              time_to_work2_minutes: 18,
              trip_to_work1: { mode: "walk", legs: [] },
              trip_to_work2: null,
            },
    }))
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const deletes = () => db.sent.filter((r) => r.op === "delete");
const updates = () => db.sent.filter((r) => r.op === "update");
const calls = (path: string) =>
  vi
    .mocked(fetch)
    .mock.calls.map(([url]) => new URL(String(url), "http://x"))
    .filter((url) => url.pathname.endsWith(path))
    .map((url) => Object.fromEntries(url.searchParams));

// Opens the app on a screen, once the zone of the saved search is known.
const openAt = async (hash = "") => {
  window.history.replaceState(null, "", hash || "/app/");
  const { rerender } = render(<IsochroneApp />);
  await waitFor(() => expect(map.props.work2).not.toBeNull());
  // What has just been drawn may not listen to a finger yet: drawing again waits for that.
  rerender(<IsochroneApp />);
};
const onDesktop = (width = 1366) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width >= Number(query.match(/\d+/)?.[0] ?? Infinity),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
const follow = (name: string | RegExp) => fireEvent.click(screen.getByRole("link", { name }));
const at = (hash: string) => waitFor(() => expect(window.location.hash).toBe(hash));
const back = async (hash: string) => {
  act(() => window.history.back());
  await at(hash);
};
const row = (address: string) => screen.getByRole("link", { name: address }).closest("li")!;
const computeZone = () => fireEvent.click(screen.getByRole("button", { name: "Calculer la zone" }));
const testAddress = (address: string) => {
  fireEvent.change(screen.getByLabelText("Lien ou adresse de l'annonce"), { target: { value: address } });
  fireEvent.click(screen.getByRole("button", { name: "Tester" }));
};
const changeWorkplace2 = async () => {
  follow(/^Modifier ?: Nos trajets/);
  fireEvent.change(screen.getByLabelText("Lieu de travail 2"), { target: { value: "9 rue Z" } });
  computeZone();
  await at("#carte");
};

describe("the saved search", () => {
  const withSearch = (over: object) => {
    const { data } = db.responses["workplaces.select"] as { data: object };
    db.responses["workplaces.select"] = { data: { ...data, ...over }, error: null };
  };

  it("has its zone computed right away, without saving anything", async () => {
    await openAt("#logements");
    expect(calls("/api/zone").map((c) => c.address)).toEqual(["1 rue A", "2 rue B"]);
    expect(row("Logement A").textContent).toContain("Dans la zone");
    expect(row("Logement B").textContent).toContain("3 min de trop pour le lieu 2");
    expect(row("Logement A").textContent).toContain("Lieu 1 : 20 min");
    expect(db.sent.every((r) => r.op === "select")).toBe(true);
  });

  it("says why there is no zone, and leads to what can be corrected", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ detail: "Adresse introuvable" }),
    } as Response);
    render(<IsochroneApp />);
    expect((await screen.findByRole("alert")).textContent).toContain("Adresse introuvable");
    follow("Régler nos trajets");
    expect((screen.getByLabelText("Lieu de travail 1") as HTMLInputElement).value).toBe("1 rue A");
    const form = screen.getByLabelText("Lieu de travail 1").closest("form")!;
    computeZone();
    // Next to what can be corrected this time.
    expect((await within(form).findByRole("alert")).textContent).toBe("Adresse introuvable");
    follow("Logements");
    expect(screen.getByRole("link", { name: "Logement A" })).toBeTruthy();
  });

  it("is not computed twice at once", async () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    window.history.replaceState(null, "", "#projet/trajets");
    render(<IsochroneApp />);
    const submit = await screen.findByRole("button", { name: "Calcul…" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    follow("Carte");
    expect(screen.getByText(/Calcul de votre zone commune/)).toBeTruthy();
  });

  it("names each person by their first name", async () => {
    withSearch({ name1: "Léa", name2: "Karim" });
    await openAt("#logements");
    expect(row("Logement A").textContent).toContain("Léa : 20 min");
    expect(row("Logement A").textContent).toContain("Karim : 25 min");
  });

  it("takes a new first name without computing the zone again", async () => {
    await openAt("#projet");
    vi.mocked(fetch).mockClear();
    follow(/^Modifier ?: Nos trajets/);
    fireEvent.change(screen.getByLabelText(/^Son prénom/), { target: { value: "Karim" } });
    computeZone();
    await at("#projet");
    expect(fetch).not.toHaveBeenCalled();
    follow("Logements");
    expect(row("Logement A").textContent).toContain("Karim : 25 min");
    await waitFor(() =>
      expect(db.sent.find((r) => r.op === "upsert")?.payload).toMatchObject({ name2: "Karim" })
    );
  });

  it("uses each workplace's own modes and duration for the zone and for a housing", async () => {
    await openAt("#projet/trajets");
    vi.mocked(fetch).mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Réglages différents pour chacun" }));
    const trip2 = within(screen.getByRole("group", { name: "Trajet vers le lieu 2" }));
    fireEvent.click(trip2.getByRole("button", { name: "Transports" }));
    fireEvent.click(trip2.getByRole("button", { name: "Vélo" }));
    fireEvent.click(trip2.getByRole("radio", { name: "Autre" }));
    fireEvent.change(trip2.getByLabelText("Durée, en minutes"), { target: { value: "15" } });
    const trip1 = within(screen.getByRole("group", { name: "Trajet vers le lieu 1" }));
    fireEvent.change(trip1.getByLabelText(/^Arriver/), { target: { value: "08:30" } });
    computeZone();
    // The map is where the result is.
    await at("#carte");

    expect(calls("/api/zone")).toEqual([
      { address: "1 rue A", minutes: "30", mode: "transit", arrive_at: "08:30" },
      { address: "2 rue B", minutes: "15", mode: "bicycle", arrive_at: "09:00" },
    ]);
    const upsert = db.sent.find((r) => r.op === "upsert")!.payload;
    expect(upsert).toMatchObject({ minutes: 30, minutes2: 15, modes2: ["bicycle"] });

    follow("Lien ou adresse d'une annonce");
    testAddress("5 rue du Temple");
    await waitFor(() => expect(calls("/api/housing")).toHaveLength(1));
    expect(calls("/api/housing")[0]).toMatchObject({
      modes1: "transit",
      modes2: "bicycle",
      arrive_at1: "08:30",
      arrive_at2: "09:00",
    });
  });

  it("says what to do first with a zone, until that is read", async () => {
    db.responses["housing_searches.select"] = { data: [], error: null };
    await openAt();
    const step = (name: RegExp) => screen.queryByRole("link", { name });
    const legend = () => screen.getAllByText(/à 30 min max pour vous deux/);
    expect(screen.getByRole("heading", { name: "Votre zone est prête" })).toBeTruthy();
    expect(step(/^Tester une première annonce/)!.getAttribute("href")).toBe("#tester");
    expect(step(/^Trouver vos aides à l'achat7 questions/)!.getAttribute("href")).toBe("#projet/aides");
    // Said once.
    expect(legend()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByText("Votre zone est prête")).toBeNull();
    expect(legend()).toHaveLength(1);
  });

  it("does not offer the aids to those who rent", async () => {
    const aids = () => screen.queryByRole("link", { name: /^Trouver vos aides/ });
    db.responses["housing_searches.select"] = { data: [], error: null };
    withSearch({ goal: "rent" });
    onDesktop();
    await openAt();
    expect(screen.getByRole("heading", { name: "Votre zone est prête" })).toBeTruthy();
    expect(aids()).toBeNull();
  });

  it("says when the zone is estimated without the timetable, and can try again", async () => {
    const answer = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const resp = await answer(url, init);
      return { ...resp, json: async () => ({ ...(await resp.json()), estimated: true }) } as Response;
    });
    render(<IsochroneApp />);
    const retry = await screen.findByRole("button", { name: "Réessayer" });
    expect(screen.getByText(/zone estimée/)).toBeTruthy();
    vi.mocked(fetch).mockImplementation(answer);
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByText(/zone estimée/)).toBeNull());
    expect(calls("/api/zone")).toHaveLength(4);
  });

  it("names both durations when there is no shared zone", async () => {
    withSearch({ minutes2: 45, modes2: ["walk"] });
    const far = structuredClone(square);
    far.geometry.coordinates[0].forEach((point) => (point[0] += 5));
    const zoneFetch = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const resp = await zoneFetch(url, init);
      if (!String(url).includes("mode=walk")) return resp;
      const body = await resp.json();
      return { ...resp, json: async () => ({ ...body, isochrone: { features: [far] } }) } as Response;
    });
    render(<IsochroneApp />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/30 min.*lieu 1.*45 min.*lieu 2/);

    // The one longer duration left to try, for both people.
    vi.mocked(fetch).mockClear();
    fireEvent.click(screen.getByRole("button", { name: "60 min" }));
    await waitFor(() => expect(calls("/api/zone").map((c) => c.minutes)).toEqual(["60", "60"]));
  });

  it("says when it could not be saved, and can try again", async () => {
    db.responses["workplaces.upsert"] = failure;
    await openAt("#projet");
    await changeWorkplace2();
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistrée/);
    db.responses["workplaces.upsert"] = { data: null, error: null };
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("offers a retry, not onboarding, when the account cannot be read", async () => {
    const profile = db.responses["profiles.select"];
    db.responses["profiles.select"] = failure;
    window.history.replaceState(null, "", "#logements");
    render(<IsochroneApp />);
    const retry = await screen.findByRole("button", { name: "Réessayer" });
    expect(router.replace).not.toHaveBeenCalled();

    db.responses["profiles.select"] = profile;
    fireEvent.click(retry);
    await screen.findByRole("link", { name: "Logement A" });
  });
});

describe("moving around", () => {
  const filters = () => screen.queryByRole("group", { name: "Lieux à afficher sur la carte" });

  it("goes from the map to a subject on a phone, and back up one screen at a time", async () => {
    await openAt();
    act(() => map.props.onChoose("h1"));
    expect(map.props.chosen).toBe("h1");
    expect(screen.getByRole("region", { name: "Logement A" }).textContent).toContain("20 min");
    follow(/^Ouvrir la fiche ?: Logement A/);
    // The map is seen until the sheet has come over it. The event is as React names it here.
    expect(filters()).toBeTruthy();
    const sheet = screen.getByRole("region", { name: "Fiche du logement" });
    fireEvent(sheet, new Event("webkitAnimationEnd", { bubbles: true }));
    expect(filters()).toBeNull();
    fireEvent.click(screen.getByText("Trajets"));
    await at("#logements/h1/trajets");
    await back("#logements/h1");
    expect(document.activeElement?.textContent).toMatch(/^Trajets/);
    await back("#carte/h1");
    expect(filters()).toBeTruthy();
    await back("");
    expect(map.props.chosen).toBeUndefined();
  });

  it("changes housing on the map without piling them up, and forgets it on an empty spot", async () => {
    await openAt();
    act(() => map.props.onChoose("h1"));
    act(() => map.props.onChoose("h2"));
    expect(window.location.hash).toBe("#carte/h2");
    act(() => map.props.onChoose(null));
    await at("");
  });

  it("keeps the list, the sheet and the map side by side on a computer", async () => {
    onDesktop();
    await openAt();
    // There is no map to go to.
    expect(screen.queryByRole("link", { name: "Carte" })).toBeNull();
    act(() => map.props.onChoose("h1"));
    expect(window.location.hash).toBe("#logements/h1");
    expect(screen.getByRole("link", { name: "Logement A" }).getAttribute("aria-current")).toBe("true");
    expect(filters()).toBeTruthy();
    // An empty spot of the map does not close what is being read.
    act(() => map.props.onChoose(null));
    follow("Fermer la fiche");
    await at("#logements");
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Logement A" }));
  });

  it("puts the sheet over the list on a narrower screen", async () => {
    onDesktop(1024);
    await openAt("#logements/h1");
    expect(screen.queryByRole("link", { name: "Logement B" })).toBeNull();
    follow("Retour aux logements");
    expect(screen.getByRole("link", { name: "Logement B" })).toBeTruthy();
  });

  it("shows the list for a housing that no longer exists", async () => {
    await openAt("#logements/gone/prix");
    expect(screen.getByRole("heading", { name: "2 logements" })).toBeTruthy();
  });
});

describe("gestures", () => {
  const front = (address: string) => row(address).querySelector("[data-front]")!;
  const statuses = () => updates().map(({ id, payload }) => [id, payload]);
  const streets = () =>
    screen.getAllByRole("link", { name: /^Logement [AB]$/ }).map((link) => link.textContent);
  const openMenu = async (address: string) => {
    fireEvent.contextMenu(front(address));
    return within(await screen.findByRole("dialog", { name: address }));
  };
  const isClosed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  beforeEach(() => {
    db.responses["housing_searches.update"] = { data: housingRow("h1", "Logement A", 2.33), error: null };
  });

  it("change a status by sliding, and take it back", async () => {
    await openAt("#logements");
    drag(front("Logement A"), [-150, 0]);
    await screen.findByText("Logement écarté");
    expect(streets()).toEqual(["Logement B", "Logement A"]);
    expect(row("Logement A").textContent).toContain("Écarté");
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(streets()).toEqual(["Logement A", "Logement B"]);
    expect(screen.queryByText("Logement écarté")).toBeNull();
    await waitFor(() =>
      expect(statuses()).toEqual([
        ["h1", { status: "rejected" }],
        ["h1", { status: null }],
      ])
    );
  });

  it("say so when a slide could not be saved, and put the housing back", async () => {
    db.responses["housing_searches.update"] = failure;
    await openAt("#logements");
    drag(front("Logement A"), [150, 0]);
    await screen.findByText("Le statut n'a pas pu être enregistré. Réessayez.");
    expect(row("Logement A").textContent).not.toContain("À contacter");
    expect(screen.queryByRole("button", { name: "Annuler" })).toBeNull();
  });

  it("forget what can be taken back on another screen", async () => {
    await openAt("#logements");
    drag(front("Logement A"), [150, 0]);
    await screen.findByRole("button", { name: "Annuler" });
    follow("Carte");
    expect(screen.queryByRole("button", { name: "Annuler" })).toBeNull();
    follow("Logements");
    expect(screen.queryByRole("button", { name: "Annuler" })).toBeNull();
  });

  it("open a menu that leads to the map, and is not there when coming back", async () => {
    await openAt("#logements");
    const menu = await openMenu("Logement A");
    fireEvent.click(menu.getByRole("link", { name: "Voir sur la carte" }));
    expect(window.location.hash).toBe("#carte/h1");
    await isClosed();
    await back("#logements");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("close that menu even when the housing is already on screen", async () => {
    onDesktop();
    await openAt("#logements/h1");
    const menu = await openMenu("Logement A");
    fireEvent.click(menu.getByRole("link", { name: "Voir sur la carte" }));
    await isClosed();
    expect(window.location.hash).toBe("#logements/h1");
  });

  it("change the status and remove a housing from its menu", async () => {
    await openAt("#logements");
    const menu = await openMenu("Logement A");
    fireEvent.click(menu.getByRole("button", { name: "Visité" }));
    // The list is behind.
    const link = screen.getByRole("link", { name: "Logement A", hidden: true });
    expect(link.closest("li")!.textContent).toContain("Visité");
    await waitFor(() => expect(statuses()).toEqual([["h1", { status: "visited" }]]));
    fireEvent.click(menu.getByRole("button", { name: "Supprimer ce logement" }));
    fireEvent.click(menu.getByRole("button", { name: "Supprimer" }));
    await isClosed();
    expect(streets()).toEqual(["Logement B"]);
    expect(deletes().map((r) => r.id)).toEqual(["h1"]);
    expect(screen.getByText("Logement supprimé")).toBeTruthy();
  });

  it("copy a housing where nothing can be shared", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, userAgent: "", clipboard: { writeText } });
    await openAt("#logements/h1");
    fireEvent.click(screen.getByRole("button", { name: "Partager" }));
    await screen.findByText(/^Copié/);
    expect(writeText).toHaveBeenCalledWith("Logement A\nLieu 1 : 20 min, Lieu 2 : 25 min");
  });

  it("have the cards of the map in the order of the list", async () => {
    await openAt("#logements");
    fireEvent.change(screen.getByLabelText("Trier par"), { target: { value: "added" } });
    follow("Carte");
    expect(screen.queryByRole("list", { name: "Logements" })).toBeNull();
    act(() => map.props.onChoose("h2"));
    const cards = within(screen.getByRole("list", { name: "Logements" }));
    expect(cards.getAllByRole("heading").map((title) => title.textContent)).toEqual([
      "Logement A",
      "Logement B",
    ]);
  });

  it("pull a card up to open its sheet, and the sheet down to close it", async () => {
    await openAt();
    act(() => map.props.onChoose("h1"));
    const card = () => screen.getByRole("region", { name: "Logement A" });
    drag(card(), [0, -40]);
    expect(window.location.hash).toBe("#carte/h1");
    drag(card(), [0, -100]);
    expect(window.location.hash).toBe("#logements/h1");
    const sheet = () => screen.getByRole("region", { name: "Fiche du logement" });
    drag(sheet(), [0, 50]);
    drag(sheet(), [0, 120]);
    // Back to the map: that is what it was over.
    await at("#carte/h1");
  });

  describe("on the map", () => {
    const point = (over = {}) => act(() => map.props.onPoint({ lat: 48.87, lon: 2.33, ...over }));
    const card = () => screen.findByRole("region", { name: "Près du 7 Rue du Lac" });

    it("tell what is there, and test it", async () => {
      db.responses["housing_searches.insert"] = {
        data: housingRow("h3", "Logement C", 2.33),
        error: null,
      };
      await openAt();
      point();
      expect(map.props.pointed).toEqual({ lat: 48.87, lon: 2.33 });
      expect((await card()).textContent).toContain("Ville-sur-Lac");
      expect((await card()).textContent).toContain("Assez près pour vous deux");
      fireEvent.click(screen.getByRole("button", { name: "Tester ici" }));
      await at("#logements/h3");
      expect(calls("/api/housing")[0].address).toBe("7 Rue du Lac, 92999 Ville-sur-Lac, France");
      expect(map.props.pointed).toBeNull();
      // The map is where it was opened from.
      await back("");
    });

    it("take the place of the cards until it is closed", async () => {
      await openAt("#carte/h1");
      point({ lon: 2.5 });
      expect((await card()).textContent).toContain("Trop loin pour vous deux");
      expect(screen.queryByRole("region", { name: "Logement A" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
      expect(screen.getByRole("region", { name: "Logement A" })).toBeTruthy();
      point();
      await card();
      // As a touch elsewhere does, without forgetting the housing.
      act(() => map.props.onChoose(null));
      expect(map.props.pointed).toBeNull();
      expect(window.location.hash).toBe("#carte/h1");
      point();
      await card();
      act(() => map.props.onChoose("h1"));
      expect(map.props.pointed).toBeNull();
    });

    it("say why it could not be tested", async () => {
      await openAt();
      point();
      await card();
      vi.mocked(fetch).mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ detail: "Adresse introuvable" }),
      } as Response);
      fireEvent.click(screen.getByRole("button", { name: "Tester ici" }));
      expect((await screen.findByRole("alert")).textContent).toBe("Adresse introuvable");
      expect(window.location.hash).toBe("");
    });

    it("offer no test where there is no address", async () => {
      await openAt();
      vi.mocked(fetch).mockResolvedValue(Response.json({ features: [] }));
      point();
      await screen.findByRole("region", { name: "Pas d'adresse ici" });
      expect(screen.queryByRole("button", { name: "Tester ici" })).toBeNull();
    });

    it("wait for a zone", async () => {
      vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
      window.history.replaceState(null, "", "/app/");
      render(<IsochroneApp />);
      await screen.findByText(/Calcul de votre zone commune/);
      point();
      expect(map.props.pointed).toBeNull();
    });
  });
});

describe("a housing", () => {
  const openListing = () => openAt("#logements/h1/annonce");
  const remove = () => {
    fireEvent.click(screen.getByRole("button", { name: "Supprimer ce logement" }));
    fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
  };

  it("is really deleted from the database", async () => {
    await openAt("#logements/h1");
    remove();
    await at("#logements");
    expect(screen.queryByRole("link", { name: "Logement A" })).toBeNull();
    expect(screen.getByRole("link", { name: "Logement B" })).toBeTruthy();
    expect(deletes()).toEqual([{ table: "housing_searches", op: "delete", id: "h1" }]);
  });

  it("is kept when the deletion fails", async () => {
    db.responses["housing_searches.delete"] = failure;
    await openAt("#logements/h1");
    remove();
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être supprimé/);
    follow("Retour aux logements");
    expect(screen.getByRole("link", { name: "Logement A" })).toBeTruthy();
  });

  it("has only what changed saved, and shown in the list", async () => {
    db.responses["housing_searches.update"] = {
      data: { ...housingRow("h1", "Logement A", 2.33), price: 1250 },
      error: null,
    };
    await openAt("#logements/h1");
    fireEvent.change(screen.getByLabelText(/^Prix ou loyer/), { target: { value: "1250" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(screen.queryByLabelText(/^Prix ou loyer/)).toBeNull());
    follow("Retour aux logements");
    expect(row("Logement A").textContent).toMatch(/1\s250\s€/);
    expect(updates()).toEqual([
      { table: "housing_searches", op: "update", id: "h1", payload: { price: 1250, surface: null } },
    ]);
  });

  it("keeps what was typed when saving fails, even after leaving", async () => {
    db.responses["housing_searches.update"] = { data: null, error: null };
    await openListing();
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Lumineux" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas enregistré/);
    follow("Logement A");
    expect(screen.getByText("Saisie non enregistrée")).toBeTruthy();
    fireEvent.click(screen.getByText("Annonce et notes"));
    expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe("Lumineux");
  });

  it("opens once tested, saved with how to get to work", async () => {
    db.responses["housing_searches.insert"] = { data: housingRow("h3", "Logement C", 2.33), error: null };
    await openAt();
    follow("Lien ou adresse d'une annonce");
    testAddress("5 rue du Temple");
    await at("#logements/h3");
    expect(screen.getByRole("heading", { name: "Logement C" })).toBe(document.activeElement);
    expect(db.sent.find((r) => r.op === "insert")!.payload).toMatchObject({
      trip1: { mode: "walk", legs: [] },
      trip2: null,
    });
    // Not to the form, which has nothing more to say.
    await back("");
  });

  describe("from the link of its listing", () => {
    const LINK = "https://www.bienici.com/annonce/vente/ville-sur-lac/appartement/2pieces/agence-123";
    const read = {
      ...housingRow("h3", "7 Rue du Lac, 92999 Ville-sur-Lac, France", 2.33),
      price: 420000,
      surface: 58,
      is_new: true,
      listing_url: LINK,
      location_meters: 50,
    };
    beforeEach(() => {
      db.responses["housing_searches.insert"] = { data: read, error: null };
    });
    // The map stops somewhere else.
    const land = (zoom: number) =>
      act(async () => placeMap.props.onLand({ lat: 48.8701, lon: 2.3301, zoom, isMoved: true }));
    // As most agencies do.
    const withoutPlace = () => {
      const answer = vi.mocked(fetch).getMockImplementation()!;
      vi.mocked(fetch).mockImplementation(async (url, init) => {
        const resp = await answer(url, init);
        if (!String(url).includes("bienici.com")) return resp;
        return { ...resp, json: async () => ({ ...(await resp.json()), blurInfo: undefined }) } as Response;
      });
    };

    it("is saved with what the listing says, to check", async () => {
      await openAt("#tester");
      testAddress(`Voir ${LINK}`);
      await at("#logements/h3");
      expect(calls("/api/housing")).toMatchObject([{ address: "7 Rue du Lac, 92999 Ville-sur-Lac, France" }]);
      expect(db.sent.find((r) => r.op === "insert")!.payload).toMatchObject({
        price: 420000,
        surface: 58,
        is_new: true,
        listing_url: LINK,
        location_meters: 50,
      });
      expect(screen.getByRole("heading", { name: "Près du 7 Rue du Lac" })).toBe(document.activeElement);
      db.responses["housing_searches.update"] = { data: read, error: null };
      fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
      await waitFor(() => expect(screen.queryByText("D'après l'annonce")).toBeNull());
      expect(screen.getByRole("link", { name: /^Prix/ })).toBeTruthy();
    });

    it("can be given its exact address later", async () => {
      db.responses["housing_searches.select"] = { data: [read], error: null };
      await openAt("#logements/h3");
      follow("Préciser");
      expect(window.location.hash).toBe("#logements/h3/adresse");
      expect(screen.queryByRole("navigation", { name: "Principal" })).toBeNull();
      db.responses["housing_searches.update"] = {
        data: { ...read, resolved_address: "9 Rue du Lac, 92999 Ville-sur-Lac, France", location_meters: 30 },
        error: null,
      };
      await land(18);
      fireEvent.click(screen.getByRole("button", { name: "C'est par ici" }));
      await at("#logements/h3");
      expect(updates().at(-1)!.payload).toMatchObject({ location_meters: 30 });
      expect(await screen.findByText("Lieu précisé, trajets recalculés")).toBeTruthy();
      expect(screen.getByRole("heading", { name: "Près du 9 Rue du Lac" })).toBeTruthy();
      expect(screen.getByRole("link", { name: "Préciser" })).toBe(document.activeElement);
    });

    it("can be placed when it does not say where, without coming back to it", async () => {
      withoutPlace();
      await openAt("#logements");
      follow("Tester");
      testAddress(LINK);
      await at("#tester/adresse");
      expect(screen.getByRole("heading", { name: "Où est ce logement ?" })).toBe(document.activeElement);
      await land(16);
      fireEvent.click(screen.getByRole("button", { name: "Tester ici" }));
      await at("#logements/h3");
      expect(db.sent.find((r) => r.op === "insert")!.payload).toMatchObject({
        price: 420000,
        listing_url: LINK,
        location_meters: 90,
      });
      expect(calls("/api/housing")).toMatchObject([{ address: "7 Rue du Lac, 92999 Ville-sur-Lac, France" }]);
      await back("#logements");
    });

    it("stays where they went while a better place is computed", async () => {
      db.responses["housing_searches.select"] = { data: [read], error: null };
      await openAt("#logements/h3");
      follow("Préciser");
      await land(18);
      let answer = () => {};
      const waited = new Promise<void>((resolve) => (answer = resolve));
      const respond = vi.mocked(fetch).getMockImplementation()!;
      vi.mocked(fetch).mockImplementation(async (url, init) => {
        if (String(url).includes("/api/housing")) await waited;
        return respond(url, init);
      });
      db.responses["housing_searches.update"] = { data: read, error: null };
      fireEvent.click(screen.getByRole("button", { name: "C'est par ici" }));
      follow("Près du 7 Rue du Lac");
      await at("#logements/h3");
      await act(async () => answer());
      expect(await screen.findByText("Lieu précisé, trajets recalculés")).toBeTruthy();
      expect(window.location.hash).toBe("#logements/h3");
    });

    it("can be tested from the town alone, which is not taken for its place", async () => {
      withoutPlace();
      db.responses["housing_searches.insert"] = { data: { ...read, location_meters: 1000 }, error: null };
      await openAt("#tester");
      testAddress(LINK);
      fireEvent.click(await screen.findByRole("button", { name: "Je n'en sais pas plus" }));
      await at("#logements/h3");
      expect(db.sent.find((r) => r.op === "insert")!.payload).toMatchObject({ location_meters: 1000 });
      expect(await screen.findByRole("heading", { name: "Centre de Ville-sur-Lac" })).toBeTruthy();
    });

    it("can be left for another one, on a phone and on a computer", async () => {
      withoutPlace();
      await openAt("#tester");
      testAddress(LINK);
      await at("#tester/adresse");
      follow("Changer d'annonce");
      await at("#tester");
      expect(screen.getByLabelText("Lien ou adresse de l'annonce")).toBe(document.activeElement);
      cleanup();
      onDesktop();
      await openAt("#logements");
      testAddress(LINK);
      await at("#tester/adresse");
      expect(screen.getByRole("heading", { name: "Où est ce logement ?" })).toBeTruthy();
      follow("Changer d'annonce");
      await waitFor(() =>
        expect(screen.getByLabelText("Lien ou adresse de l'annonce")).toBe(document.activeElement)
      );
    });

    it("is asked for again when the page is loaded again", async () => {
      await openAt("#tester/adresse");
      expect(screen.getByLabelText("Lien ou adresse de l'annonce")).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "Où est ce logement ?" })).toBeNull();
    });

    it("stays approximate when only its trips are computed again", async () => {
      db.responses["housing_searches.select"] = {
        data: [{ ...read, created_at: "2026-07-01T00:00:00Z" }],
        error: null,
      };
      await openAt("#logements/h3");
      fireEvent.click(screen.getByRole("button", { name: /^Recalculer/ }));
      await waitFor(() => expect(updates().at(-1)?.payload).toMatchObject({ location_meters: 50 }));
    });

    it("opens again instead of being added twice", async () => {
      db.responses["housing_searches.select"] = { data: [read], error: null };
      await openAt("#tester");
      testAddress("https://www.bienici.com/annonce/agence-123?q=1");
      await at("#logements/h3");
      expect(calls("/api/housing")).toEqual([]);
      expect(calls("/realEstateAd.json")).toEqual([]);
    });

    it("is tested at once when another app shares it", async () => {
      await openAt(`/app/?text=${encodeURIComponent(`Voir ${LINK}`)}`);
      await at("#logements/h3");
      expect(window.location.search).toBe("");
      expect(calls("/api/housing")).toHaveLength(1);
    });

    it("is tested when it was shared before signing in with Google", async () => {
      sessionStorage.setItem("shared-listing", LINK);
      db.isBackFromGoogle = true;
      await openAt("/app/#access_token=abc");
      await at("#logements/h3");
      expect(calls("/api/housing")).toHaveLength(1);
    });

    it("is not placed where the server did not find it", async () => {
      const answer = vi.mocked(fetch).getMockImplementation()!;
      vi.mocked(fetch).mockImplementation(async (url, init) => {
        const resp = await answer(url, init);
        if (!String(url).includes("/api/housing")) return resp;
        return { ...resp, json: async () => ({ ...(await resp.json()), lat: 48.8 }) } as Response;
      });
      await openAt("#tester");
      testAddress(LINK);
      expect((await screen.findByRole("alert")).textContent).toMatch(/n'a pas retrouvé cette adresse/);
      expect(screen.getByRole("heading", { name: "Près du 7 Rue du Lac" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Tester ici" }));
      await waitFor(() => expect(calls("/api/housing")).toHaveLength(2));
      expect(db.sent.some((r) => r.op === "insert")).toBe(false);
    });
  });

  it("is not added when it could not be saved, and its address is not lost", async () => {
    db.responses["housing_searches.insert"] = failure;
    await openAt("#tester");
    testAddress("5 rue du Temple");
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistré/);
    expect((screen.getByLabelText("Lien ou adresse de l'annonce") as HTMLInputElement).value).toBe(
      "5 rue du Temple"
    );
    expect(map.props.housingMarkers).toHaveLength(2);
  });

  it("does not keep old times once a workplace changed, and can compute them again", async () => {
    await openAt("#projet");
    await changeWorkplace2();
    follow("Logements");
    expect(row("Logement A").textContent).not.toContain("20 min");

    db.responses["housing_searches.update"] = {
      data: {
        ...housingRow("h1", "Logement C", 2.33),
        time_to_work1_minutes: 12,
        created_at: "2026-08-03T00:00:00Z",
        price: 1250,
      },
      error: null,
    };
    fireEvent.click(within(row("Logement A")).getByRole("button", { name: /^Recalculer/ }));
    await screen.findByRole("link", { name: "Logement C" });
    expect(row("Logement C").textContent).toContain("Lieu 1 : 12 min");
    expect(row("Logement C").textContent).toMatch(/1\s250\s€/);
    expect(screen.queryByRole("link", { name: "Logement A" })).toBeNull();
    // Updated in place: deleting the row would lose its details.
    expect(updates()).toMatchObject([{ id: "h1", payload: { created_at: "now" } }]);
    expect(db.sent.some((r) => r.op === "insert" || r.op === "delete")).toBe(false);
  });

  it("is left as it was when its new times could not be saved", async () => {
    await openAt("#projet");
    await changeWorkplace2();
    follow("Logements");
    // No error but no row either: what a refusal by row level security looks like.
    db.responses["housing_searches.update"] = { data: null, error: null };
    fireEvent.click(within(row("Logement A")).getByRole("button", { name: /^Recalculer/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistrés/);
    expect(screen.queryByRole("link", { name: "Logement C" })).toBeNull();
  });
});

describe("the places around", () => {
  it("remembers the types picked on the map", async () => {
    await openAt();
    fireEvent.click(screen.getByRole("button", { name: "Parc" }));
    await waitFor(() =>
      expect(updates()).toEqual([
        { table: "workplaces", op: "update", id: "u1", payload: { default_poi_groups: ["parks"] } },
      ])
    );
    follow("Notre projet");
    const project = screen.getByRole("region", { name: "Notre projet" });
    expect(within(project).getByText("Parc").tagName).toBe("LI");
  });

  it("tells how far the chosen ones are, even past the zone, and shows them", async () => {
    const workplaces = db.responses["workplaces.select"] as { data: object };
    db.responses["workplaces.select"] = {
      data: { ...workplaces.data, default_poi_groups: ["school", "padel"] },
      error: null,
    };
    // The zone stops at 48.89.
    // The first housing is 4 km from there, the second one is outside.
    const within: Outline = [[2.27, 48.8], [2.5, 48.8], [2.5, 49], [2.27, 49], [2.27, 48.8]];
    const school = { lat: 48.8909, lon: 2.33, name: "Jules Ferry", group: "school", sport: null } as const;
    vi.mocked(searchPlaces).mockClear().mockResolvedValueOnce({ pois: [school], within, partial: false });
    db.responses["housing_searches.select"] = {
      data: [{ ...housingRow("h1", "Logement A", 2.33), lat: 48.8891 }, housingRow("h2", "Logement B", 3)],
      error: null,
    };
    await openAt("#logements/h1");
    fireEvent.click(await screen.findByText(/^École à 200 m/));
    expect(vi.mocked(searchPlaces).mock.calls.map(([, groups]) => groups)).toEqual([["school", "padel"]]);
    expect(screen.getByText("Padel à plus de 4 km")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "École à 200 m : Jules Ferry" }));
    expect(window.location.hash).toBe("#carte/h1");
    expect(map.props.shownPlace).toMatchObject({ poi: school, housing: { id: "h1" } });

    act(() => map.props.onChoose("h2"));
    follow(/^Ouvrir la fiche ?: Logement B/);
    expect(screen.queryByText(/^École à/)).toBeNull();
  });

  it("lists every type, by theme", async () => {
    await openAt();
    const opener = screen.getByRole("button", { name: /^Lieux/ });
    expect(screen.queryByRole("button", { name: "Crèche" })).toBeNull();
    fireEvent.click(opener);
    expect(opener.getAttribute("aria-expanded")).toBe("true");
    expect(await screen.findByText(/relevés sur OpenStreetMap le 2 décembre 2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Crèche" }));
    fireEvent.keyDown(screen.getByRole("group", { name: "Enfants" }), { key: "Escape" });
    expect(opener.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(opener);
    // In use, so it stays in sight.
    expect(screen.getByRole("button", { name: "Crèche" }).getAttribute("aria-pressed")).toBe("true");
    await waitFor(() =>
      expect(updates().at(-1)?.payload).toEqual({ default_poi_groups: ["childcare"] })
    );
  });
});

describe("their own places", () => {
  const placeField = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Lieu ou adresse" });
  const fill = (name: string, address: string) => {
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: name } });
    fireEvent.change(placeField(), { target: { value: address } });
  };
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const withPlace = (over = {}) => {
    db.responses["my_places.select"] = { data: [placeRow(over)], error: null };
  };
  const savedTrips = () =>
    updates()
      .filter((r) => r.table === "housing_searches")
      .map((r) => [r.id, (r.payload as { place_trips: unknown }).place_trips]);

  it("give and save the time from each housing once added", async () => {
    db.responses["my_places.insert"] = { data: placeRow(), error: null };
    db.responses["housing_searches.update"] = { data: housingRow("h1", "x", 1), error: null };
    await openAt("#projet");
    click("Ajouter un lieu");
    fill(" Piscine ", "1 rue du bassin, 92999");
    click("Ajouter ce lieu");
    await screen.findByText("Piscine");
    expect(screen.queryByLabelText("Nom")).toBeNull();
    follow("Logements");
    follow("Logement A");
    expect(await screen.findByText("Piscine : 12 min à pied")).toBeTruthy();
    follow("Retour aux logements");
    await at("#logements");
    follow("Logement B");
    expect(screen.getByText("Piscine : 25 min en transports")).toBeTruthy();
    expect(calls("/api/place")).toEqual([{ address: "1 rue du bassin, 92999" }]);
    expect(calls("/api/trips")).toEqual([{ homes: "48.87,2.33;48.87,3", places: "48.9,2.35" }]);
    expect(db.sent.find((r) => r.op === "insert")).toEqual({
      table: "my_places",
      op: "insert",
      payload: {
        user_id: "u1",
        name: "Piscine",
        resolved_address: "1 Rue du Bassin",
        lat: 48.9,
        lon: 2.35,
      },
    });
    expect(savedTrips()).toEqual([
      ["h1", { "48.9,2.35": { minutes: 12, mode: "walk" } }],
      ["h2", { "48.9,2.35": { minutes: 25, mode: "transit" } }],
    ]);
  });

  it("are saved where the one that was chosen is, without looking for it again", async () => {
    db.responses["my_places.insert"] = { data: placeRow(), error: null };
    await openAt("#projet");
    click("Ajouter un lieu");
    fireEvent.focus(placeField());
    fireEvent.change(placeField(), { target: { value: "ville-sur" } });
    fireEvent.click(await screen.findByRole("option", { name: /^Ville-sur-Lac/ }));
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Piscine" } });
    click("Ajouter ce lieu");
    await screen.findByText("Piscine");
    expect(calls("/api/place")).toEqual([]);
    expect(db.sent.find((r) => r.op === "insert")!.payload).toEqual({
      user_id: "u1",
      name: "Piscine",
      resolved_address: "Ville-sur-Lac",
      lat: 48.87,
      lon: 2.33,
    });
  });

  it("only have the times that are not saved asked for", async () => {
    withPlace();
    const trips = { "48.9,2.35": { minutes: 7, mode: "walk" } };
    db.responses["housing_searches.select"] = {
      data: [
        { ...housingRow("h1", "Logement A", 2.33), place_trips: trips },
        housingRow("h2", "Logement B", 3),
      ],
      error: null,
    };
    await openAt("#logements/h1");
    expect(screen.getByText("Piscine : 7 min à pied")).toBeTruthy();
    await waitFor(() => expect(calls("/api/trips")).toEqual([{ homes: "48.87,3", places: "48.9,2.35" }]));
  });

  it("give the distance when the times cannot be computed, without asking in a loop", async () => {
    withPlace();
    const answer = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) =>
      String(url).includes("/api/trips")
        ? ({ ok: false, status: 502, json: async () => ({}) } as Response)
        : answer(url, init)
    );
    await openAt("#logements/h1");
    expect(screen.getByText("Piscine à 3,6 km")).toBeTruthy();
    expect(calls("/api/trips")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(savedTrips()).toEqual([]);
  });

  it("give the time from a housing that was just tested", async () => {
    withPlace();
    db.responses["housing_searches.select"] = { data: [], error: null };
    db.responses["housing_searches.insert"] = { data: housingRow("h3", "Logement C", 2.33), error: null };
    await openAt("#tester");
    testAddress("5 rue du Temple");
    expect(await screen.findByText("Piscine : 12 min à pied")).toBeTruthy();
    expect(savedTrips().map(([id]) => id)).toEqual(["h3"]);
  });

  it("are renamed without computing anything again", async () => {
    withPlace();
    db.responses["my_places.update"] = { data: placeRow({ name: "Bassin" }), error: null };
    await openAt("#logements/h1/lieux");
    await waitFor(() => expect(savedTrips()).toHaveLength(2));
    click("Modifier Piscine");
    expect(screen.queryByRole("button", { name: "Ajouter un lieu" })).toBeNull();
    fill("Bassin", "1 Rue du Bassin");
    click("Enregistrer");
    expect((await screen.findByText("Bassin")).closest("li")!.textContent).toContain("12 min à pied");
    expect(calls("/api/place")).toEqual([]);
    expect(calls("/api/trips")).toHaveLength(1);
    expect(updates().find((r) => r.table === "my_places")).toEqual({
      table: "my_places",
      op: "update",
      id: "p1",
      payload: { name: "Bassin", resolved_address: "1 Rue du Bassin", lat: 48.9, lon: 2.35 },
    });
  });

  it("are edited from the map, with the times computed again for a new address", async () => {
    withPlace({ resolved_address: "9 Rue Ancienne", lat: 48.8 });
    db.responses["my_places.update"] = { data: placeRow(), error: null };
    await openAt();
    act(() => map.props.onEditPlace(map.props.myPlaces[0]));
    expect(window.location.hash).toBe("#projet");
    expect(placeField().value).toBe("9 Rue Ancienne");
    fill("Piscine", "1 rue du bassin, 92999");
    click("Enregistrer");
    await waitFor(() =>
      expect(calls("/api/trips").map((c) => c.places)).toEqual(["48.8,2.35", "48.9,2.35"])
    );
  });

  it("keep what was typed when they cannot be found or saved", async () => {
    db.responses["my_places.insert"] = failure;
    await openAt("#projet");
    click("Ajouter un lieu");
    fill("Piscine", "1 rue du bassin, 92999");
    click("Ajouter ce lieu");
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistré/);
    expect((screen.getByLabelText("Nom") as HTMLInputElement).value).toBe("Piscine");
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ detail: "Adresse introuvable : 1 rue du bassin, 92999" }),
    } as Response);
    click("Ajouter ce lieu");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Adresse introuvable/));
    expect(calls("/api/trips")).toEqual([]);
  });

  it("are removed, unless the database refuses", async () => {
    withPlace();
    db.responses["my_places.delete"] = failure;
    await openAt();
    // From the map, the message has to be somewhere.
    await act(async () => map.props.onRemovePlace(map.props.myPlaces[0]));
    expect(window.location.hash).toBe("#projet");
    expect(screen.getByRole("alert").textContent).toMatch(/pas pu être supprimé/);
    expect(screen.getByText("Piscine")).toBeTruthy();
    db.responses["my_places.delete"] = { data: null, error: null };
    click("Supprimer Piscine");
    await waitFor(() => expect(screen.queryByText("Piscine")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(deletes().at(-1)).toEqual({ table: "my_places", op: "delete", id: "p1" });
  });

  it("stop at five", async () => {
    db.responses["my_places.select"] = {
      data: [1, 2, 3, 4, 5].map((i) => placeRow({ id: `p${i}`, name: `Lieu n° ${i}`, lat: 48 + i / 10 })),
      error: null,
    };
    await openAt("#projet");
    expect(screen.getByText(/5 lieux au maximum/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ajouter un lieu" })).toBeNull();
  });

  it("do not hide the rest when they could not be loaded", async () => {
    db.responses["my_places.select"] = failure;
    await openAt("#projet");
    expect(screen.getByRole("alert").textContent).toMatch(/pas pu être chargés/);
    expect(screen.queryByRole("button", { name: "Ajouter un lieu" })).toBeNull();
    follow("Logements");
    expect(screen.getByRole("link", { name: "Logement A" })).toBeTruthy();
  });
});

describe("buying a home", () => {
  const answersRow = {
    user_id: "u1",
    people: 2,
    is_single_borrower: false,
    last_owned: "over_10_years",
    is_exempt: false,
    income: 55000,
    savings: 40000,
    is_private_employee: true,
    is_social_tenant: false,
  };
  // Without a number, no energy label is asked for.
  const home = { ...housingRow("h1", "Rue du Lac, 92999 Ville-sur-Lac", 2.33), price: 420000, surface: 58 };

  beforeEach(() => {
    db.responses["housing_searches.select"] = { data: [home], error: null };
    db.responses["buyer_answers.select"] = { data: answersRow, error: null };
  });

  it("remembers that a flat is new, unless it could not be saved", async () => {
    db.responses["housing_searches.update"] = { data: { ...home, is_new: true }, error: null };
    await openAt("#logements/h1/prix");
    const isNew = () => screen.getByRole<HTMLInputElement>("radio", { name: "Neuf" }).checked;
    fireEvent.click(screen.getByRole("radio", { name: "Neuf" }));
    expect(isNew()).toBe(true);
    await waitFor(() =>
      expect(updates()).toContainEqual({
        table: "housing_searches",
        op: "update",
        payload: { is_new: true },
        id: "h1",
      })
    );
    db.responses["housing_searches.update"] = { data: null, error: null };
    fireEvent.click(screen.getByRole("radio", { name: "Ancien" }));
    expect(await screen.findByText(/Ce choix n'a pas pu être enregistré/)).toBeTruthy();
    expect(isNew()).toBe(true);
  });

  it("saves the answers in the account, then erases them", async () => {
    await openAt("#logements/h1/aides");
    expect(await screen.findByText("Appartement ancien à 420 000 €, 2 personnes, 40 000 € d'apport")).toBeTruthy();
    follow("Modifier nos réponses");
    follow(/^Revenus fiscaux/);
    fireEvent.change(screen.getByLabelText(/^Revenus de/), { target: { value: "90000" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await at("#logements/h1/aides/reponses");
    expect(db.sent.find((r) => r.op === "upsert")).toEqual({
      table: "buyer_answers",
      op: "upsert",
      payload: { ...answersRow, income: 90000 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Effacer nos réponses" }));
    await at("#logements/h1");
    expect(await screen.findByRole("link", { name: "Répondre à 7 questions" })).toBeTruthy();
    expect(deletes()).toEqual([{ table: "buyer_answers", op: "delete", id: "u1" }]);
  });

  it("has the same answers for every housing, in the project", async () => {
    await openAt("#projet");
    expect(screen.getByText(/^2 personnes, 55 000 € par an, primo-accédants/)).toBeTruthy();
    follow(/^Modifier ?: Nos aides/);
    expect(screen.getByRole("link", { name: /^Dans le logement ?2/ })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("link", { name: "Notre projet" })[0]);
    await at("#projet");
  });

  it("gives a question the whole screen of a phone", async () => {
    db.responses["buyer_answers.select"] = { data: null, error: null };
    await openAt("#projet");
    follow("Trouver nos aides");
    expect(screen.getByRole("heading", { name: /^Combien serez-vous/ })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Principal" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Fermer/ }));
    await at("#projet");
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeTruthy();
  });

  it("forgets the answers in progress when they sign out", async () => {
    db.responses["buyer_answers.select"] = { data: null, error: null };
    await openAt("#projet/aides");
    fireEvent.click(screen.getByRole("radio", { name: "2" }));
    expect(sessionStorage.length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: /^Fermer/ }));
    await at("#projet");
    fireEvent.click(screen.getByRole("button", { name: /^Se déconnecter/ }));
    expect(sessionStorage.length).toBe(0);
  });

  it("is left out for those who rent, as soon as they say so", async () => {
    await openAt("#projet");
    const choice = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
    expect(choice("Les deux").checked).toBe(true);
    expect(screen.getByRole("heading", { name: "Nos aides à l'achat" })).toBeTruthy();
    fireEvent.click(choice("Louer"));
    expect(screen.queryByRole("heading", { name: "Nos aides à l'achat" })).toBeNull();
    await waitFor(() =>
      expect(updates()).toEqual([{ table: "workplaces", op: "update", payload: { goal: "rent" }, id: "u1" }])
    );
    // Its address is still there, for one.
    act(() => go({ space: "project", page: "aides" }));
    expect(choice("Louer").checked).toBe(true);
    act(() => go({ space: "homes", home: "h1", topic: "aides" }));
    expect(screen.getByRole("heading", { name: "Rue du Lac" })).toBeTruthy();
    expect(screen.queryByText("Aides")).toBeNull();
  });

  it("is shown again when they still wonder, unless it could not be saved", async () => {
    const { data } = db.responses["workplaces.select"] as { data: object };
    db.responses["workplaces.select"] = { data: { ...data, goal: "rent" }, error: null };
    await openAt("#projet");
    const choice = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
    expect(choice("Louer").checked).toBe(true);
    fireEvent.click(choice("Les deux"));
    await waitFor(() => expect(updates().at(-1)!.payload).toEqual({ goal: null }));
    db.responses["workplaces.update"] = failure;
    fireEvent.click(choice("Acheter"));
    expect(await screen.findByText(/Ce choix n'a pas pu être enregistré/)).toBeTruthy();
    expect(choice("Les deux").checked).toBe(true);
  });

  it("says when the answers could not be loaded", async () => {
    db.responses["buyer_answers.select"] = failure;
    await openAt("#logements/h1");
    expect(screen.getByText(/Vos réponses n'ont pas pu être chargées/)).toBeTruthy();
    // They may exist: nothing to fill in again.
    follow("Notre projet");
    expect(screen.queryByRole("link", { name: "Trouver nos aides" })).toBeNull();
  });
});
