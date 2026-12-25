// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";

import { wrappedOgVersion } from "../lib/wrapped";
import {
  FIXTURE_DAILY,
  FIXTURE_INSIGHTS,
  FIXTURE_NOW,
  wrappedFixture,
} from "../lib/wrapped-fixture";
import { loadWrappedPage, wrappedHead } from "./$user_/wrapped.$year";

/**
 * The loader runs over the real derived API client, which resolves
 * `globalThis.fetch` once: one stub stays for the file and asks the current
 * test's `respond`. happy-dom selects the client build (no SSR cookie).
 */
let respond: (url: URL) => Response;
const requested: URL[] = [];

beforeAll(() => {
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requested.push(url);
    return Promise.resolve(respond(url));
  });
});

afterAll(() => vi.unstubAllGlobals());

function stubApi(next: (url: URL) => Response) {
  respond = next;
  requested.length = 0;
}

function profileApi(login: string) {
  return (url: URL) => {
    if (url.pathname.endsWith("/identity")) return Response.json({ avatarUrl: null, login });
    if (url.pathname.endsWith("/daily")) return Response.json(FIXTURE_DAILY);
    return Response.json(FIXTURE_INSIGHTS);
  };
}

describe("Wrapped page loader", () => {
  it("reads one year of the profile and keeps only the summary", async () => {
    stubApi(profileApi("alice"));

    const summary = await loadWrappedPage("alice", "2026", {}, FIXTURE_NOW);

    expect(summary).toEqual(wrappedFixture());
    const daily = requested.find((url) => url.pathname === "/profiles/alice/daily");
    expect(Object.fromEntries(daily?.searchParams ?? [])).toEqual({
      groupBy: "sourceModel",
      includeRank: "true",
      since: "2026-01-01",
      until: "2026-12-31",
    });
  });

  it("404s an unknown profile, and a year without a Wrapped before asking the API", async () => {
    stubApi(() =>
      Response.json(
        { _tag: "UserNotFound", login: "ghost", message: "User not found." },
        { status: 404 },
      ),
    );

    await expect(loadWrappedPage("ghost", "2026", {}, FIXTURE_NOW)).rejects.toMatchObject({
      isNotFound: true,
    });
    requested.length = 0;
    for (const year of ["2023", "2027", "latest"]) {
      await expect(loadWrappedPage("ghost", year, {}, FIXTURE_NOW)).rejects.toMatchObject({
        isNotFound: true,
      });
    }
    expect(requested).toEqual([]);
  });

  it("redirects an old or differently cased login, keeping the scene", async () => {
    stubApi(profileApi("alice"));

    await expect(
      loadWrappedPage("Alice", "2026", { scene: "earthrise" }, FIXTURE_NOW),
    ).rejects.toMatchObject({
      options: {
        params: { user: "alice", year: "2026" },
        search: { scene: "earthrise" },
        statusCode: 301,
      },
    });
  });
});

describe("Wrapped page head", () => {
  it("advertises its own preview image, versioned by what the card shows", () => {
    const summary = wrappedFixture();
    const content = JSON.stringify(wrappedHead(summary));

    expect(content).toContain("alice's 2026 Wrapped");
    expect(content).toContain(
      `https://maxxing.nrght.eu/og/wrapped/alice/2026.png?v=${wrappedOgVersion(summary)}`,
    );
    expect(content).toContain("max-image-preview:large");
  });

  it("keeps a year without usage out of search and on the site's image", () => {
    const content = JSON.stringify(
      wrappedHead(wrappedFixture({ daily: { ...FIXTURE_DAILY, days: [] } })),
    );

    expect(content).toContain("noindex");
    expect(content).not.toContain("/og/wrapped/");
  });
});
