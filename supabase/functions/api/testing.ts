// Stands in for every other service: a test lists the answers it needs.
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { handle } from "./handler.ts";

export const KEY = "geoapify-key";
const SUPABASE = "https://project.supabase.co";
Deno.env.set("SUPABASE_URL", SUPABASE);
Deno.env.set("GEOAPIFY_API_KEY", KEY);
Deno.env.set("SUPABASE_SECRET_KEYS", JSON.stringify({ default: "sb_secret_test" }));

export const URLS = {
  keys: `${SUPABASE}/auth/v1/.well-known/jwks.json`,
  geocode: "https://api.geoapify.com/v1/geocode/search",
  isoline: "https://api.geoapify.com/v1/isoline",
  routing: "https://api.geoapify.com/v1/routing",
  places: "https://api.geoapify.com/v2/places",
  stops: "https://api.transitous.org/api/v1/one-to-all",
  plan: "https://api.transitous.org/api/v1/plan",
  ignZone: "https://data.geopf.fr/navigation/isochrone",
  ignRoute: "https://data.geopf.fr/navigation/itineraire",
  overpass: "https://overpass-api.de/api/interpreter",
  quota: `${SUPABASE}/rest/v1/rpc/use_quota`,
  readCache: `${SUPABASE}/rest/v1/rpc/read_poi_cache`,
  writeCache: `${SUPABASE}/rest/v1/poi_cache`,
};

const { publicKey, privateKey } = await generateKeyPair("ES256");
const JWKS = { keys: [{ ...(await exportJWK(publicKey)), alg: "ES256", kid: "k1" }] };

export function token({ audience = "authenticated", expires = "1h", key = privateKey } = {}) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setSubject("u1")
    .setAudience(audience)
    .setExpirationTime(expires)
    .sign(key);
}

export type Call = {
  url: string;
  params: Record<string, string>;
  headers: Headers;
  // deno-lint-ignore no-explicit-any
  body: any;
};
type Answer = Response | Error | object | ((call: Call) => Response | Error | object);

const GEOCODED = {
  features: [{
    geometry: { coordinates: [2.359, 48.855] },
    properties: { formatted: "10 Rue de Rivoli, 75004 Paris" },
  }],
};
const DEFAULTS: Record<string, Answer> = {
  [URLS.keys]: JWKS,
  [URLS.geocode]: GEOCODED,
  [URLS.quota]: () => Response.json(true),
  [URLS.readCache]: () => Response.json([]),
  [URLS.writeCache]: () => new Response(null, { status: 201 }),
};

// Runs `test` with these answers, and what was logged in `logs`.
export async function withServices(
  answers: Record<string, Answer>,
  test: (services: { calls: (url: string) => Call[]; logs: string[] }) => Promise<void>,
) {
  const real = { fetch: globalThis.fetch, warn: console.warn, error: console.error };
  const calls: Call[] = [];
  const logs: string[] = [];
  console.warn = console.error = (...args: unknown[]) => logs.push(args.map(String).join(" "));
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const { origin, pathname, searchParams } = new URL(request.url);
    const text = await request.text();
    const call = {
      url: origin + pathname,
      params: Object.fromEntries(searchParams),
      headers: request.headers,
      body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text,
    };
    calls.push(call);
    let answer = answers[call.url] ?? DEFAULTS[call.url];
    if (answer === undefined) throw new Error(`Unexpected call to ${call.url}`);
    if (typeof answer === "function") answer = answer(call);
    if (answer instanceof Error) throw answer;
    return answer instanceof Response ? answer.clone() : Response.json(answer);
  }) as typeof fetch;
  try {
    await test({ calls: (url) => calls.filter((call) => call.url === url), logs });
  } finally {
    globalThis.fetch = real.fetch;
    console.warn = real.warn;
    console.error = real.error;
  }
}

export async function get(
  path: string,
  params: Record<string, string>,
  authorization: string | null = null,
) {
  const url = `http://localhost/api/${path}?${new URLSearchParams(params)}`;
  const headers = { Authorization: authorization ?? `Bearer ${await token()}` };
  const response = await handle(new Request(url, { headers }));
  return { status: response.status, headers: response.headers, body: await response.json() };
}
