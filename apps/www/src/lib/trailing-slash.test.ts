import { describe, expect, it } from "vite-plus/test";

import { trailingSlashRedirect } from "./trailing-slash";

function redirectOf(url: string, method = "GET") {
  const response = trailingSlashRedirect(new Request(url, { method }));

  return response === null
    ? null
    : { location: response.headers.get("location"), status: response.status };
}

describe("trailingSlashRedirect", () => {
  it("permanently redirects a trailing-slash URL to the one without", () => {
    expect(redirectOf("https://maxxing.nrght.eu/stats/")).toEqual({
      location: "https://maxxing.nrght.eu/stats",
      status: 301,
    });
    expect(redirectOf("https://maxxing.nrght.eu/pondorasti/", "HEAD")).toEqual({
      location: "https://maxxing.nrght.eu/pondorasti",
      status: 301,
    });
    expect(redirectOf("https://maxxing.nrght.eu/sitemap.xml/")?.location).toBe(
      "https://maxxing.nrght.eu/sitemap.xml",
    );
  });

  it("keeps the query string", () => {
    expect(redirectOf("https://maxxing.nrght.eu/pondorasti/?agent=claude&range=1m")?.location).toBe(
      "https://maxxing.nrght.eu/pondorasti?agent=claude&range=1m",
    );
  });

  it("leaves the home page and slash-less URLs to the router", () => {
    expect(redirectOf("https://maxxing.nrght.eu/")).toBeNull();
    expect(redirectOf("https://maxxing.nrght.eu/?window=7d")).toBeNull();
    expect(redirectOf("https://maxxing.nrght.eu/stats")).toBeNull();
    expect(redirectOf("https://maxxing.nrght.eu/og/pondorasti.png?v=1")).toBeNull();
  });

  it("collapses repeated slashes in one hop", () => {
    expect(redirectOf("https://maxxing.nrght.eu/stats///")?.location).toBe(
      "https://maxxing.nrght.eu/stats",
    );
  });

  it("never redirects off the site", () => {
    for (const path of ["//evil.example/", "/%2F%2Fevil.example/", "/\\\\evil.example/"]) {
      const location = redirectOf(`https://maxxing.nrght.eu${path}`)?.location;

      expect({ origin: new URL(location ?? "").origin, path }).toEqual({
        origin: "https://maxxing.nrght.eu",
        path,
      });
    }
  });

  it("only answers reads", () => {
    expect(redirectOf("https://maxxing.nrght.eu/stats/", "POST")).toBeNull();
  });
});
