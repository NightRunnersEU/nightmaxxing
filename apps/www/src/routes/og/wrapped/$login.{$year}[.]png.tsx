import { createFileRoute } from "@tanstack/react-router";

import { isOldLogin, loginRedirectResponse } from "../../../lib/login-redirect";
import { captureOgCardScreenshot, renderOgImage, type OgImageDeps } from "../../../lib/og-image";
import { getOgRuntimeEnv } from "../../../lib/og-runtime";
import { parseWrappedYear, wrappedOgVersion, type WrappedSummary } from "../../../lib/wrapped";
import { loadPublicWrapped } from "../../../lib/wrapped-data";

/**
 * A Wrapped's Open Graph PNG, captured from `/og-card/wrapped/...` and cached
 * in R2 under its own `<login>/wrapped-<year>` scope, which is also where a
 * failed capture looks for an earlier image. Always the wide card with the
 * persona's scene: letting the URL pick one would multiply captures.
 */

interface WrappedOgRouteContext {
  context?: unknown;
  params: { login: string; year: string };
  request: Request;
}

interface WrappedOgRouteDeps extends OgImageDeps {
  loadWrapped(login: string, year: string): Promise<WrappedSummary | null>;
}

const defaultDeps: WrappedOgRouteDeps = {
  // The scene is a separate file: a picture taken before it arrives would be kept for good.
  captureScreenshot: (browser, url) => captureOgCardScreenshot(browser, url, "networkidle0"),
  getRuntimeEnv: getOgRuntimeEnv,
  loadWrapped: async (login, yearParam) => {
    const now = new Date();
    const year = parseWrappedYear(yearParam, now);

    return year === null ? null : loadPublicWrapped(login, year, now);
  },
};

function makeWrappedOgImageHandler(deps: WrappedOgRouteDeps = defaultDeps) {
  return async function handleWrappedOgImageRequest({
    context,
    params,
    request,
  }: WrappedOgRouteContext): Promise<Response> {
    // Settled here so an old login can redirect before any image work; a
    // failed load still reaches renderOgImage, which owns the fallback.
    const loaded = await deps.loadWrapped(params.login, params.year).then(
      (summary) => ({ ok: true as const, summary }),
      (error: unknown) => ({ error, ok: false as const }),
    );
    if (loaded.ok && loaded.summary !== null) {
      const { login, year } = loaded.summary;
      if (isOldLogin(params.login, login)) {
        return loginRedirectResponse(
          request,
          `/og/wrapped/${encodeURIComponent(login)}/${year}.png`,
        );
      }
    }

    return renderOgImage(deps, {
      context,
      request,
      resolveTarget: async () => {
        if (!loaded.ok) {
          throw loaded.error;
        }
        // Nothing to picture: pages for an empty year use the site's image.
        if (loaded.summary === null || loaded.summary.activeDays === 0) {
          return null;
        }
        const { login, year } = loaded.summary;

        return {
          cardPath: `/og-card/wrapped/${encodeURIComponent(login)}/${year}`,
          currentVersion: wrappedOgVersion(loaded.summary),
          scope: wrappedOgScope(login, year),
        };
      },
    });
  };
}

function wrappedOgScope(login: string, year: number): string {
  return `${login}/wrapped-${year}`;
}

const Route = createFileRoute("/og/wrapped/$login/{$year}.png")({
  server: {
    handlers: {
      GET: makeWrappedOgImageHandler(),
    },
  },
});

export { makeWrappedOgImageHandler, Route, wrappedOgScope };

export type { WrappedOgRouteDeps };
