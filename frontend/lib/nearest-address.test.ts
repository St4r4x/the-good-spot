import { afterEach, describe, expect, it, vi } from "vitest";
import { nearestAddress } from "./nearest-address";

afterEach(() => vi.unstubAllGlobals());

const answer = (features: object[]) => vi.fn(async () => Response.json({ features }));

describe("nearestAddress", () => {
  it("is written as it is tested", async () => {
    const fetched = answer([
      {
        geometry: { coordinates: [2.3301, 48.8701] },
        properties: { type: "housenumber", name: "7 Rue du Lac", postcode: "92999", city: "Ville-sur-Lac", citycode: "92999", distance: 13 },
      },
    ]);
    vi.stubGlobal("fetch", fetched);
    expect(await nearestAddress(48.87, 2.33)).toEqual({
      address: "7 Rue du Lac, 92999 Ville-sur-Lac, France",
      lat: 48.8701,
      lon: 2.3301,
      townCode: "92999",
      distance: 13,
    });
    const [[url]] = fetched.mock.calls as unknown as [[string]];
    expect(Object.fromEntries(new URL(url).searchParams)).toMatchObject({
      lat: "48.87",
      lon: "2.33",
      type: "housenumber",
      limit: "1",
    });
  });

  it("is null where there is none", async () => {
    vi.stubGlobal("fetch", answer([]));
    expect(await nearestAddress(48.87, 2.33)).toBeNull();
  });

  it("fails when the service does", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    await expect(nearestAddress(48.87, 2.33)).rejects.toThrow("HTTP 503");
  });
});
