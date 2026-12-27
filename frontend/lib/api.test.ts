import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorMessage, fetchHousing, fetchIsochrone, prepareIsochrone } from "./api";

vi.hoisted(() => vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co"));

describe("fetchIsochrone", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls the function of the Supabase project", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchIsochrone("1 rue Test", 30, "transit", "08:30");

    const calledUrl = fetchMock.mock.calls[0][0] as string;
    const { origin, pathname, searchParams } = new URL(calledUrl);
    expect(origin + pathname).toBe("https://project.supabase.co/functions/v1/api/zone");
    expect(searchParams.get("arrive_at")).toBe("08:30");
  });
});

describe("prepareIsochrone", () => {
  const answer = (status: number, body: object = {}) =>
    ({ ok: status === 200, status, json: async () => body }) as Response;
  const fetchMock = vi.fn<typeof fetch>();
  const zone = () => fetchIsochrone("1 rue Test", 30, "walk", "09:00");
  const prepare = () => prepareIsochrone("1 rue Test", 30, "walk", "09:00");
  beforeEach(() => vi.stubGlobal("fetch", fetchMock.mockReset().mockResolvedValue(answer(200))));
  afterEach(() => vi.unstubAllGlobals());

  it("has the zone asked for once, before it is needed", async () => {
    prepare();
    prepare();
    await zone();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await fetchIsochrone("2 rue Test", 30, "walk", "09:00");
    await zone();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("leaves no trace when it fails", async () => {
    fetchMock.mockResolvedValueOnce(answer(503));
    prepare();
    await new Promise((resolve) => setTimeout(resolve));
    await expect(zone()).resolves.toEqual({});
  });
});

describe("errorMessage", () => {
  it("shows the backend's own explanation when there is one", () => {
    expect(errorMessage(404, "Adresse introuvable : x")).toBe("Adresse introuvable : x");
  });

  it("explains the daily limit (the function leaves its wording to the page)", () => {
    expect(errorMessage(429, undefined)).toMatch(/limite.*demain/i);
  });

  it("explains an expired session", () => {
    expect(errorMessage(401, "Authentification requise.")).toMatch(/reconnectez-vous/i);
  });

  it("never exposes a bare status code or a non-text detail", () => {
    for (const [status, detail] of [
      [500, undefined],
      [422, [{ msg: "field required" }]],
    ] as const) {
      const message = errorMessage(status, detail);
      expect(message).not.toMatch(/\d{3}|object/);
      expect(message).toMatch(/réessayez/i);
    }
  });
});

describe("fetchHousing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends each workplace's own modes and hour in a single request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    const work = { lat: 48.8, lon: 2.3 };
    await fetchHousing("1 rue Test", work, work, [
      { minutes: "30", modes: ["bicycle"], arriveAt: "09:00" },
      { minutes: "30", modes: ["transit", "walk"], arriveAt: "10:30" },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const params = new URL(fetchMock.mock.calls[0][0], "http://x").searchParams;
    expect(params.get("modes1")).toBe("bicycle");
    expect(params.get("modes2")).toBe("transit,walk");
    expect([params.get("arrive_at1"), params.get("arrive_at2")]).toEqual(["09:00", "10:30"]);
  });
});
