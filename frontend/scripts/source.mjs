// Each source usually answers within a minute. GitHub stops the task after 15: a slow one would
// keep the whole site from going online, instead of only its own data from being updated.
const MINUTE = 60_000;
const allSources = AbortSignal.timeout(9 * MINUTE);

export const limit = () => AbortSignal.any([AbortSignal.timeout(3 * MINUTE), allSources]);

export async function download(url) {
  const response = await fetch(url, { signal: limit() });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}
