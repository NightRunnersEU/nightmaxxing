import { describe, expect, it, vi } from "vite-plus/test";

import type { OgRuntimeEnv } from "../lib/og-runtime";
import { wrappedOgVersion, type WrappedSummary } from "../lib/wrapped";
import { FIXTURE_DAILY, wrappedFixture } from "../lib/wrapped-fixture";
import { makeWrappedOgImageHandler } from "./og/wrapped/$login.{$year}[.]png";

describe("Wrapped preview image", () => {
  function harness(summary: WrappedSummary | null) {
    const stored = new Map<string, Uint8Array>();
    const env: OgRuntimeEnv = {
      BROWSER: { quickAction: () => Promise.reject(new Error("unused")) },
      BUCKET: {
        get: (key) => {
          const bytes = stored.get(key);
          return Promise.resolve(
            bytes === undefined
              ? null
              : { arrayBuffer: () => Promise.resolve(new Uint8Array(bytes).buffer) },
          );
        },
        list: ({ prefix }) =>
          Promise.resolve({
            objects: [...stored.keys()]
              .filter((key) => key.startsWith(prefix))
              .map((key) => ({ key })),
          }),
        put: (key, value) =>
          Promise.resolve(void stored.set(key, new Uint8Array(value as ArrayBuffer))),
      },
    };
    const captureScreenshot = vi.fn(() => Promise.resolve(new Uint8Array([1, 2, 3])));
    const handler = makeWrappedOgImageHandler({
      captureScreenshot,
      getRuntimeEnv: () => Promise.resolve(env),
      loadWrapped: () => Promise.resolve(summary),
    });
    const get = (login = "alice", query = "") =>
      handler({
        params: { login, year: "2026" },
        request: new Request(`https://maxxing.nrght.eu/og/wrapped/${login}/2026.png${query}`),
      });

    return { captureScreenshot, get, stored };
  }

  it("captures the card once and caches it under the year's own scope", async () => {
    const summary = wrappedFixture();
    const { captureScreenshot, get, stored } = harness(summary);

    const first = await get("alice", `?v=${wrappedOgVersion(summary)}`);
    const second = await get();

    expect(first.headers.get("cache-control")).toContain("immutable");
    expect(second.headers.get("x-og-source")).toBe("cache");
    expect(captureScreenshot).toHaveBeenCalledOnce();
    expect(captureScreenshot).toHaveBeenCalledWith(
      expect.anything(),
      "https://maxxing.nrght.eu/og-card/wrapped/alice/2026",
    );
    expect([...stored.keys()]).toEqual([
      `og/${encodeURIComponent("alice/wrapped-2026")}/${wrappedOgVersion(summary)}.png`,
    ]);
  });

  it("redirects an old login and 404s a hidden profile or an empty year", async () => {
    const renamed = await harness(wrappedFixture({ login: "alice-dev" })).get("alice");
    expect(renamed.status).toBe(301);
    expect(renamed.headers.get("location")).toBe(
      "https://maxxing.nrght.eu/og/wrapped/alice-dev/2026.png",
    );

    expect((await harness(null).get()).status).toBe(404);
    const empty = wrappedFixture({ daily: { ...FIXTURE_DAILY, days: [] } });
    expect((await harness(empty).get()).status).toBe(404);
  });
});
