// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IsochroneApp } from "./isochrone-app";

type Result = { data?: unknown; error: { message: string } | null };

const { router, db } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  db: {
    responses: {} as Record<string, unknown>,
    sent: [] as { table: string; op: string; payload?: unknown; id?: unknown }[],
  },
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

const housingRow = (id: string, address: string, lon: number) => ({
  id,
  user_id: "u1",
  resolved_address: address,
  lat: 48.87,
  lon,
  in_zone: false,
  time_to_work1_minutes: 20,
  time_to_work2_minutes: 25,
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
      data: [housingRow("h1", "Logement A", 2.33), housingRow("h2", "Logement B", 3)],
      error: null,
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes("/api/zone")
          ? { resolved_address: "Résolue", lat: 48.87, lon: 2.32, isochrone: { features: [square] } }
          : {
              resolved_address: "Logement C",
              lat: 48.87,
              lon: 2.33,
              time_to_work1_minutes: 12,
              time_to_work2_minutes: 18,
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
const computeZone = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Calculer la zone" }));
  await screen.findAllByText("Résolue");
};

describe("IsochroneApp", () => {
  it("really deletes a housing from the database", async () => {
    render(<IsochroneApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Supprimer Logement A" }));
    await waitFor(() => expect(screen.queryByText("Logement A")).toBeNull());
    expect(deletes()).toEqual([{ table: "housing_searches", op: "delete", id: "h1" }]);
    expect(screen.getByText("Logement B")).toBeTruthy();
  });

  it("keeps the housing and says so when the deletion fails", async () => {
    db.responses["housing_searches.delete"] = failure;
    render(<IsochroneApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Supprimer Logement A" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/pas pu être supprimé/);
    expect(screen.getByText("Logement A")).toBeTruthy();
  });

  it("keeps tested housings after computing a zone and refreshes their status", async () => {
    render(<IsochroneApp />);
    await computeZone();
    expect(screen.getByText("Logement A").closest("li")!.textContent).toContain("Dans la zone");
    expect(screen.getByText("Logement B").closest("li")!.textContent).toContain("Hors zone");
    expect(screen.getByText("Logement A").closest("li")!.textContent).toContain("Lieu 1 : 20 min");
  });

  it("stops showing old travel times once a workplace changed, and can recompute them", async () => {
    render(<IsochroneApp />);
    fireEvent.change(await screen.findByLabelText("Lieu de travail 2"), {
      target: { value: "9 rue Z" },
    });
    await computeZone();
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
    fireEvent.change(await screen.findByLabelText("Lieu de travail 2"), {
      target: { value: "9 rue Z" },
    });
    await computeZone();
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
    fireEvent.click(await screen.findByRole("button", { name: "Ouvrir la fiche de Logement A" }));
    fireEvent.change(screen.getByLabelText("Statut"), { target: { value: "visit_planned" } });
    fireEvent.change(screen.getByLabelText(/^Loyer ou prix/), { target: { value: "1250" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect((await screen.findByRole("status")).textContent).toMatch(/enregistrée/);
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
    fireEvent.click(await screen.findByRole("button", { name: "Ouvrir la fiche de Logement A" }));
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
    await computeZone();
    const input = screen.getByLabelText("Adresse d'un logement à tester") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "5 rue du Temple" } });
    fireEvent.click(screen.getByRole("button", { name: "Tester ce logement" }));
    await screen.findByText("Logement C");
    expect(screen.getByRole("alert").textContent).toMatch(/pas enregistré/);
    expect(input.value).toBe("");
  });

  it("uses each workplace's own modes and duration for the zone and for a housing", async () => {
    render(<IsochroneApp />);
    fireEvent.click(await screen.findByLabelText("Réglages différents pour chacun"));
    const trip2 = within(screen.getByRole("group", { name: "Trajet vers le lieu 2" }));
    fireEvent.click(trip2.getByRole("button", { name: "Transports" }));
    fireEvent.click(trip2.getByRole("button", { name: "Vélo" }));
    fireEvent.change(trip2.getByLabelText(/^Max/), { target: { value: "15" } });
    await computeZone();

    const calls = (path: string) =>
      vi
        .mocked(fetch)
        .mock.calls.map(([url]) => new URL(String(url), "http://x"))
        .filter((url) => url.pathname === path)
        .map((url) => Object.fromEntries(url.searchParams));
    expect(calls("/api/zone")).toEqual([
      { address: "1 rue A", minutes: "30", mode: "transit" },
      { address: "2 rue B", minutes: "15", mode: "bicycle" },
    ]);
    const upsert = db.sent.find((r) => r.op === "upsert")!.payload;
    expect(upsert).toMatchObject({ minutes: 30, minutes2: 15, modes2: ["bicycle"] });

    fireEvent.change(screen.getByLabelText("Adresse d'un logement à tester"), {
      target: { value: "5 rue du Temple" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tester ce logement" }));
    await screen.findByText("Logement C");
    expect(calls("/api/housing")).toHaveLength(1);
    expect(calls("/api/housing")[0]).toMatchObject({ modes1: "transit", modes2: "bicycle" });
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
    await computeZone();
    expect(screen.getByRole("alert").textContent).toMatch(/30 min.*lieu 1.*45 min.*lieu 2/);
  });

  it("folds the panel after a zone is computed so mobile users see the map", async () => {
    render(<IsochroneApp />);
    await computeZone();
    expect(screen.getByRole("button", { name: /^The Good Spot/, expanded: false })).toBeTruthy();
  });

  it("keeps the panel open when the workplaces could not be saved, so the error is visible", async () => {
    db.responses["workplaces.upsert"] = failure;
    render(<IsochroneApp />);
    await computeZone();
    expect(screen.getByRole("alert").textContent).toMatch(/pas pu être enregistrés/);
    expect(screen.getByRole("button", { name: /^The Good Spot/, expanded: true })).toBeTruthy();
  });
});
