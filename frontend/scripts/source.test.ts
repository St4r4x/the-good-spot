// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const server = createServer((request, response) => {
  if (request.url === "/refused") response.writeHead(403).end();
  else if (request.url === "/fine") response.end("ok");
  // Starts to answer, then hangs.
  else response.write("a little");
});
let address = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("a source", () => {
  it("is downloaded, or says why not", async () => {
    const { download } = await import("./source.mjs");
    expect(await (await download(`${address}/fine`)).text()).toBe("ok");
    await expect(download(`${address}/refused`)).rejects.toThrow(`${address}/refused: HTTP 403`);
  });

  it("is given up when it is too slow, even once it has started to answer", async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const waited = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(50));
    vi.resetModules();
    const { download } = await import("./source.mjs");
    const response = await download(`${address}/slow`);
    await expect(response.text()).rejects.toThrow(/timeout/);
    // GitHub stops the task after 15 minutes: the others need some of them.
    expect(Math.max(...waited.mock.calls.map(([ms]) => ms))).toBeLessThan(12 * 60_000);
    waited.mockRestore();
  });
});
