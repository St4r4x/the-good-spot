// An answer the page can show as it is. Without a detail, the page has its own words.
export class HttpError extends Error {
  constructor(readonly status: number, readonly detail: string | null) {
    super(detail ?? `HTTP ${status}`);
  }
}

// Another service failed. Never holds the address that was called: it carries the key
// of Geoapify, and where people live and work.
export class UpstreamError extends Error {
  constructor(readonly reason: string, readonly status: number | null = null) {
    super(`${reason} status=${status}`);
  }
}

export type Params = Record<string, string | number | boolean>;
export type Point = [lat: number, lon: number];

// An outline, in the encoding of Google: https://developers.google.com/maps/documentation/utilities/polylinealgorithm
// `precision` is its number of decimals.
export type Path = { points: string; precision: number };

type Options = { params?: Params; timeout?: number } & Omit<RequestInit, "signal">;

// The response is returned whatever its status.
export async function request(
  url: string,
  { params = {}, timeout = 30, ...init }: Options = {},
): Promise<Response> {
  const query = new URLSearchParams(
    Object.entries(params).map(([name, value]) => [name, String(value)]),
  );
  try {
    return await fetch(query.size ? `${url}?${query}` : url, {
      ...init,
      signal: AbortSignal.timeout(timeout * 1000),
    });
  } catch (error) {
    throw new UpstreamError(error instanceof Error ? error.name : "Error");
  }
}

// deno-lint-ignore no-explicit-any
export async function jsonOf(response: Response): Promise<any> {
  if (!response.ok) {
    await response.body?.cancel();
    throw new UpstreamError("HTTP", response.status);
  }
  try {
    return await response.json();
  } catch (error) {
    throw new UpstreamError(error instanceof Error ? error.name : "Error", response.status);
  }
}
