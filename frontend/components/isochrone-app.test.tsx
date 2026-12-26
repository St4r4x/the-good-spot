// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IsochroneApp } from "./isochrone-app";
import { searchPlaces } from "@/lib/places";
import type { Outline } from "@/lib/pois";

type Result = { data?: unknown; error: { message: string } | null };

const { router, db } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  db: {
    responses: {} as Record<string, unknown>,
    sent: [] as { table: string; op: string; payload?: unknown; id?: unknown }[],
  },
}));

vi.mock("@/lib/places", () => ({
  placesDate: async () => "2026-12-02",
  searchPlaces: vi.fn(async () => ({ pois: [], within: null, partial: false })),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));

// Like the real supabase-js query builder, this one is lazy: nothing is
// "sent" until the builder is awaited (.then is called). A forgotten await
// therefore shows up here as a request that never happened.
vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: () =>
        Promise.resolve({
          data: { session: { user: { id: "u1", email: "a@b.fr" }, access_token: "t" } },
        }),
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

beforeEach(() => {
  router.replace.mockClear();
  db.sent = [];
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
        url.includes("/api/zone")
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
// The zone of the saved search is computed as soon as the page opens.
const openForm = async () => {
  await screen.findAllByText("Résolue");
  fireEvent.click(await screen.findByRole("button", { name: "Modifier" }));
};
const submitForm = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Calculer la zone" }));
  await screen.findByRole("button", { name: "Modifier" });
};
const openSheet = async (address: string) =>
  fireEvent.click(await screen.findByRole("button", { name: `Ouvrir la fiche de ${address}` }));
const testAddress = (address: string) => {
  fireEvent.change(screen.getByLabelText("Tester un logement"), { target: { value: address } });
  fireEvent.click(screen.getByRole("button", { name: "Tester" }));
};
const calls = (path: string) =>
  vi
    .mocked(fetch)
    .mock.calls.map(([url]) => new URL(String(url), "http://x"))
    .filter((url) => url.pathname.endsWith(path))
    .map((url) => Object.fromEntries(url.searchParams));

describe("IsochroneApp", () => {
  it("really deletes a housing from the database", async () => {
    render(<IsochroneApp />);
    await openSheet("Logement A");
    fireEvent.click(screen.getByRole("button", { name: "Supprimer Logement A" }));
    await waitFor(() => expect(screen.queryByText("Logement A")).toBeNull());
    expect(deletes()).toEqual([{ table: "housing_searches", op: "delete", id: "h1" }]);
    expect(screen.getByText("Logement B")).toBeTruthy();
  });

  it("keeps the housing and says so when the deletion fails", async () => {
    db.responses["housing_searches.delete"] = failure;
    render(<IsochroneApp />);
    await openSheet("Logement A");
    fireEvent.click(screen.getByRole("button", { name: "Supprimer Logement A" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être supprimé/);
    expect(screen.getByText("Logement A")).toBeTruthy();
  });

  it("shows the saved search's zone right away, without saving anything", async () => {
    render(<IsochroneApp />);
    await screen.findAllByText("Résolue");
    expect(calls("/api/zone").map((c) => c.address)).toEqual(["1 rue A", "2 rue B"]);
    expect(screen.getByText("Logement A").closest("li")!.textContent).toContain("Dans la zone");
    expect(screen.getByText("Logement B").closest("li")!.textContent).toContain("3 min de trop pour le lieu 2");
    expect(screen.getByText("Logement A").closest("li")!.textContent).toContain("Lieu 1 : 20 min");
    expect(db.sent.every((r) => r.op === "select")).toBe(true);
  });

  it("opens the form with the reason when the zone cannot be computed", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ detail: "Adresse introuvable" }),
    } as Response);
    render(<IsochroneApp />);
    expect((await screen.findByRole("alert")).textContent).toBe("Adresse introuvable");
    expect((screen.getByLabelText("Lieu de travail 1") as HTMLInputElement).value).toBe("1 rue A");
    expect(screen.queryByRole("button", { name: "Annuler" })).toBeNull();
    expect(screen.getByText("Logement A")).toBeTruthy();
  });

  it("does not open the form while its result is on the way", async () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    render(<IsochroneApp />);
    const edit = await screen.findByRole("button", { name: "Modifier" });
    expect((edit as HTMLButtonElement).disabled).toBe(true);
  });

  it("uses the first names of the saved search", async () => {
    const row = (db.responses["workplaces.select"] as { data: object }).data;
    db.responses["workplaces.select"] = { data: { ...row, name1: "Léa", name2: "Karim" }, error: null };
    render(<IsochroneApp />);
    await screen.findAllByText("Résolue");
    const text = screen.getByText("Logement A").closest("li")!.textContent;
    expect(text).toContain("Léa : 20 min");
    expect(text).toContain("Karim : 25 min");
  });

  it("saves a new first name without computing the zone again", async () => {
    render(<IsochroneApp />);
    await openForm();
    vi.mocked(fetch).mockClear();
    fireEvent.change(screen.getByLabelText(/^Son prénom/), { target: { value: "Karim" } });
    await submitForm();
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByText("Logement A").closest("li")!.textContent).toContain("Karim : 25 min");
    await waitFor(() =>
      expect(db.sent.find((r) => r.op === "upsert")?.payload).toMatchObject({ name2: "Karim" })
    );
  });

  it("remembers the places picked on the map", async () => {
    render(<IsochroneApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Parc" }));
    await waitFor(() =>
      expect(updates()).toEqual([
        { table: "workplaces", op: "update", id: "u1", payload: { default_poi_groups: ["parks"] } },
      ])
    );
  });

  it("tells how far the chosen places are from each housing, even past the zone", async () => {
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
    render(<IsochroneApp />);
    const near = await screen.findByText("École à 200 m");
    const item = near.closest("li li")!.parentElement!.closest("li")!;
    expect(item.textContent).toContain("Logement A");
    expect(item.textContent).toContain("Padel à plus de 4 km");
    expect(vi.mocked(searchPlaces).mock.calls.map(([, groups]) => groups)).toEqual([["school", "padel"]]);
    expect(screen.getByText("Logement B").closest("li")!.textContent).not.toContain("École");

    await openSheet("Logement A");
    expect(item.textContent).toContain("École à 200 m : Jules Ferry");
  });

  it("lists every type of place, by theme", async () => {
    render(<IsochroneApp />);
    const opener = await screen.findByRole("button", { name: /^Lieux/ });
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

  it("stops showing old travel times once a workplace changed, and can recompute them", async () => {
    render(<IsochroneApp />);
    await openForm();
    fireEvent.change(screen.getByLabelText("Lieu de travail 2"), { target: { value: "9 rue Z" } });
    await submitForm();
    const item = screen.getByText("Logement A").closest("li")!;
    expect(item.textContent).not.toContain("20 min");

    db.responses["housing_searches.update"] = {
      data: {
        ...housingRow("h1", "Logement C", 2.33),
        time_to_work1_minutes: 12,
        created_at: "2026-08-03T00:00:00Z",
        price: 1250,
      },
      error: null,
    };
    fireEvent.click(screen.getAllByRole("button", { name: /Recalculer/ })[0]);
    const updated = (await screen.findByText("Logement C")).closest("li")!;
    expect(updated.textContent).toContain("Lieu 1 : 12 min");
    expect(updated.textContent).toMatch(/1\s250\s€/);
    expect(screen.queryByText("Logement A")).toBeNull();
    // Updated in place: deleting the row would lose its details.
    expect(updates()).toMatchObject([{ id: "h1", payload: { created_at: "now" } }]);
    expect(db.sent.some((r) => r.op === "insert" || r.op === "delete")).toBe(false);
  });

  it("keeps the old housing when recomputed times could not be saved", async () => {
    render(<IsochroneApp />);
    await openForm();
    fireEvent.change(screen.getByLabelText("Lieu de travail 2"), { target: { value: "9 rue Z" } });
    await submitForm();
    // No error but no row either: what a refusal by row level security looks like.
    db.responses["housing_searches.update"] = { data: null, error: null };
    fireEvent.click(screen.getAllByRole("button", { name: /Recalculer/ })[0]);
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistrés/);
    expect(screen.getByText("Logement A")).toBeTruthy();
    expect(screen.queryByText("Logement C")).toBeNull();
  });

  it("saves a housing's details and shows them in the list", async () => {
    db.responses["housing_searches.update"] = {
      data: { ...housingRow("h1", "Logement A", 2.33), status: "visit_planned", price: 1250 },
      error: null,
    };
    render(<IsochroneApp />);
    await openSheet("Logement A");
    fireEvent.change(screen.getByLabelText("Statut"), { target: { value: "visit_planned" } });
    fireEvent.change(screen.getByLabelText(/^Loyer ou prix/), { target: { value: "1250" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect((await screen.findByText(/^Fiche enregistrée/)).getAttribute("role")).toBe("status");
    expect(screen.getByText("Logement A").closest("li")!.textContent).toMatch(
      /1\s250\s€ · Visite prévue/
    );
    expect(updates()).toEqual([
      {
        table: "housing_searches",
        op: "update",
        id: "h1",
        payload: {
          status: "visit_planned",
          price: 1250,
          surface: null,
          listing_url: null,
          notes: null,
        },
      },
    ]);
  });

  it("keeps the typed details and says so when saving them fails", async () => {
    db.responses["housing_searches.update"] = { data: null, error: null };
    render(<IsochroneApp />);
    await openSheet("Logement A");
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Lumineux" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistrée/);
    expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe("Lumineux");
  });

  it("offers a retry, not onboarding, when the account cannot be read", async () => {
    const profile = db.responses["profiles.select"];
    db.responses["profiles.select"] = failure;
    render(<IsochroneApp />);
    const retry = await screen.findByRole("button", { name: "Réessayer" });
    expect(router.replace).not.toHaveBeenCalled();

    db.responses["profiles.select"] = profile;
    fireEvent.click(retry);
    await screen.findByText("Logement A");
  });

  it("tells the user when a tested housing could not be saved", async () => {
    db.responses["housing_searches.insert"] = failure;
    render(<IsochroneApp />);
    await screen.findAllByText("Résolue");
    testAddress("5 rue du Temple");
    await screen.findByText("Logement C");
    expect(screen.getByRole("alert").textContent).toMatch(/pas enregistré/);
    expect((screen.getByLabelText("Tester un logement") as HTMLInputElement).value).toBe("");
  });

  it("uses each workplace's own modes and duration for the zone and for a housing", async () => {
    render(<IsochroneApp />);
    await openForm();
    vi.mocked(fetch).mockClear();
    fireEvent.click(screen.getByLabelText("Réglages différents pour chacun"));
    const trip2 = within(screen.getByRole("group", { name: "Trajet vers le lieu 2" }));
    fireEvent.click(trip2.getByRole("button", { name: "Transports" }));
    fireEvent.click(trip2.getByRole("button", { name: "Vélo" }));
    fireEvent.change(trip2.getByLabelText(/^Max/), { target: { value: "15" } });
    const trip1 = within(screen.getByRole("group", { name: "Trajet vers le lieu 1" }));
    fireEvent.change(trip1.getByLabelText(/^Arriver/), { target: { value: "08:30" } });
    await submitForm();

    expect(calls("/api/zone")).toEqual([
      { address: "1 rue A", minutes: "30", mode: "transit", arrive_at: "08:30" },
      { address: "2 rue B", minutes: "15", mode: "bicycle", arrive_at: "09:00" },
    ]);
    const upsert = db.sent.find((r) => r.op === "upsert")!.payload;
    expect(upsert).toMatchObject({ minutes: 30, minutes2: 15, modes2: ["bicycle"] });

    testAddress("5 rue du Temple");
    await screen.findByText("Logement C");
    expect(calls("/api/housing")).toHaveLength(1);
    expect(calls("/api/housing")[0]).toMatchObject({
      modes1: "transit",
      modes2: "bicycle",
      arrive_at1: "08:30",
      arrive_at2: "09:00",
    });
  });

  it("saves how to get to work with a tested housing", async () => {
    render(<IsochroneApp />);
    await screen.findAllByText("Résolue");
    testAddress("5 rue du Temple");
    await screen.findByText("Logement C");
    expect(db.sent.find((r) => r.op === "insert")!.payload).toMatchObject({
      trip1: { mode: "walk", legs: [] },
      trip2: null,
    });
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
    const row = (db.responses["workplaces.select"] as { data: object }).data;
    db.responses["workplaces.select"] = {
      data: { ...row, minutes2: 45, modes2: ["walk"] },
      error: null,
    };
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
    await waitFor(() =>
      expect(calls("/api/zone").map((c) => c.minutes)).toEqual(["60", "60"])
    );
  });

  it("folds the list over the map on mobile, and opens it on a new housing", async () => {
    render(<IsochroneApp />);
    await screen.findAllByText("Résolue");
    const isOpen = () =>
      screen.getByRole("button", { name: /^\d logements$/ }).getAttribute("aria-expanded");
    expect(isOpen()).toBe("false");
    db.responses["housing_searches.insert"] = { data: housingRow("h3", "Logement C", 2.33), error: null };
    testAddress("5 rue du Temple");
    await screen.findByText("Logement C");
    expect(isOpen()).toBe("true");
    await openForm();
    await submitForm();
    expect(isOpen()).toBe("false");
  });

  it("says when the search could not be saved, and can try again", async () => {
    db.responses["workplaces.upsert"] = failure;
    render(<IsochroneApp />);
    await openForm();
    await submitForm();
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être enregistrée/);
    db.responses["workplaces.upsert"] = { data: null, error: null };
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
