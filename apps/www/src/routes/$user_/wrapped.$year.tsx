import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import noticesUrl from "../../../../../THIRD_PARTY_NOTICES.md?url&no-inline";
import { RecapDialog } from "../../components/recap/recap-dialog";
import { SCENE_IDS, type SceneId } from "../../components/wrapped/scene-ids";
import { SCENES } from "../../components/wrapped/scenes";
import { WrappedStudio } from "../../components/wrapped/wrapped-studio";
import { WrappedTitle } from "../../components/wrapped/wrapped-title";
import { isNotFoundApiError } from "../../lib/api";
import { formatMonthDay } from "../../lib/format";
import { LOGIN_REDIRECT_HEADERS } from "../../lib/login-redirect";
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "../../lib/og";
import { meQueryOptions } from "../../lib/queries";
import { optionalSearchParam, searchParam } from "../../lib/search";
import { pageHead } from "../../lib/seo";
import {
  parseWrappedYear,
  wrappedDescription,
  wrappedOgImageUrl,
  wrappedPath,
  wrappedTitle,
  type WrappedSummary,
} from "../../lib/wrapped";
import { loadWrapped } from "../../lib/wrapped-data";

/**
 * A profile's year in review (Nightmaxxing): a cover with a Play button for
 * the full-screen story, and the card to customize, download and share. Not
 * nested under `/$user`, whose page has no outlet.
 */

const wrappedSearchSchema = Schema.toStandardSchemaV1(
  Schema.Struct({
    /** The story is open. In the URL so Back closes it and links can open it. */
    play: searchParam(Schema.Boolean, false),
    /** The chosen scene; missing means the persona's. */
    scene: optionalSearchParam(Schema.Literals(SCENE_IDS)),
  }),
);

type WrappedSearch = typeof wrappedSearchSchema.Type;

const DEFAULT_WRAPPED_SEARCH = { play: false, scene: undefined } as const satisfies WrappedSearch;

const Route = createFileRoute("/$user_/wrapped/$year")({
  validateSearch: wrappedSearchSchema,
  search: { middlewares: [stripSearchParams<WrappedSearch>(DEFAULT_WRAPPED_SEARCH)] },
  // The search is not a dependency: opening the story must not refetch.
  loader: ({ location, params }) => loadWrappedPage(params.user, params.year, location.search),
  staleTime: 60_000,
  // Hovering a link preloads it; without this every hover would load it again.
  preloadStaleTime: 60_000,
  head: ({ loaderData }) => (loaderData === undefined ? {} : wrappedHead(loaderData)),
  component: WrappedPage,
});

function wrappedHead(summary: WrappedSummary) {
  const empty = summary.activeDays === 0;
  const image = wrappedOgImageUrl(summary);

  return pageHead({
    description: wrappedDescription(summary),
    // A year without usage keeps the site's own image.
    meta: empty
      ? []
      : [
          { content: image, property: "og:image" },
          { content: String(OG_IMAGE_WIDTH), property: "og:image:width" },
          { content: String(OG_IMAGE_HEIGHT), property: "og:image:height" },
          { content: "summary_large_image", name: "twitter:card" },
          { content: image, name: "twitter:image" },
        ],
    noindex: empty,
    path: wrappedPath(summary.login, summary.year),
    title: wrappedTitle(summary),
  });
}

/** The year's summary, or a 404 for an unknown profile or a year Wrapped has none for. */
async function loadWrappedPage(
  login: string,
  yearParam: string,
  search: Partial<WrappedSearch> = {},
  now = new Date(),
): Promise<WrappedSummary> {
  const year = parseWrappedYear(yearParam, now);
  if (year === null) {
    throw notFound();
  }
  const summary = await loadWrapped(login, year, now).catch((error: unknown) => {
    throw isNotFoundApiError(error) ? notFound() : error;
  });
  if (summary.login !== login) {
    throw redirect({
      headers: LOGIN_REDIRECT_HEADERS,
      params: { user: summary.login, year: String(year) },
      search,
      statusCode: 301,
      to: "/$user/wrapped/$year",
    });
  }

  return summary;
}

function WrappedPage() {
  const summary = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: viewer } = useQuery(meQueryOptions);
  const playRef = useRef<HTMLButtonElement>(null);
  // The dialog only exists in the browser: a closed <dialog> would paint during SSR.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Closing the story returns keyboard users to Play, also when a link opened it.
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (wasPlaying.current && !search.play && document.activeElement === document.body) {
      playRef.current?.focus({ preventScroll: true });
    }
    wasPlaying.current = search.play;
  }, [search.play]);
  const { activeDays, firstDate, login, open, persona, year } = summary;
  const scene = search.scene ?? persona.scene;
  const accent = { "--accent": SCENES[scene].accent } as CSSProperties;

  if (activeDays === 0) {
    return (
      <div className="wr-dark wr-page px-4 py-16 sm:px-10" style={accent}>
        <p className="wr-eyebrow">Year in review / {year}</p>
        <h1 className="text-2xl font-semibold tracking-tight">No usage synced for {year}.</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          <Link className="text-accent hover:underline" params={{ user: login }} to="/$user">
            @{login}
          </Link>{" "}
          has nothing to wrap for this year.
        </p>
      </div>
    );
  }

  const setPlay = (play: boolean) =>
    void navigate({
      // Opening adds a history entry, so Back closes the story; closing goes on from there.
      replace: !play,
      resetScroll: false,
      search: (previous) => ({ ...previous, play }),
    });
  const setScene = (next: SceneId) =>
    void navigate({
      replace: true,
      resetScroll: false,
      search: (previous) => ({ ...previous, scene: next === persona.scene ? undefined : next }),
    });
  const viewerLogin = viewer?.user.login;

  return (
    <>
      <div className="wr-dark wr-page" style={accent}>
        <div className="grid items-center gap-10 px-4 py-10 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-14">
          <section className="min-w-0">
            <p className="wr-eyebrow">
              Year in review <span className="text-muted-foreground">/ {year}</span>
            </p>
            <h1>
              <span className="sr-only">{wrappedTitle(summary)}</span>
              <WrappedTitle className="block w-full max-w-md" decorative />
            </h1>
            <p className="wr-cursor mt-6 text-base text-foreground/80">
              <Link className="text-accent hover:underline" params={{ user: login }} to="/$user">
                @{login}
              </Link>
              ’s year in tokens, visualized.
            </p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {persona.name}: {login} {persona.detail}
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              <button
                aria-haspopup="dialog"
                className="wr-btn"
                data-primary="true"
                onClick={() => setPlay(true)}
                ref={playRef}
                type="button"
              >
                ▶ Play the story
              </button>
              {viewerLogin === login ? null : (
                <GetYours viewerLogin={viewerLogin} year={String(year)} />
              )}
            </div>
          </section>
          <WrappedStudio
            // Another person's Wrapped starts from the defaults.
            key={`${login}-${year}`}
            onSceneChange={setScene}
            paused={search.play}
            scene={scene}
            summary={summary}
          />
        </div>
        <p className="border-t border-border px-4 py-4 text-xs leading-5 text-muted-foreground sm:px-8">
          {open ? `${year} is still running, so these numbers will change. ` : ""}
          Based on usage synced since {firstDate === null ? year : formatMonthDay(firstDate)}. Spend
          is estimated at API prices, not what was paid; free or unpriced models count as $0. Art by{" "}
          <a
            className="underline hover:text-foreground"
            href="https://ascii.rest"
            rel="noopener noreferrer"
            target="_blank"
          >
            ascii.rest
          </a>{" "}
          (
          <a className="underline hover:text-foreground" href={noticesUrl} target="_blank">
            MIT license
          </a>
          ).
        </p>
      </div>
      {mounted && search.play ? (
        <RecapDialog onClose={() => setPlay(false)} scene={scene} summary={summary} />
      ) : null}
    </>
  );
}

/** Where a visitor goes for their own: their Wrapped when signed in, else the install steps. */
function GetYours({ viewerLogin, year }: { viewerLogin: string | undefined; year: string }) {
  return viewerLogin === undefined ? (
    <Link className="wr-btn" to="/">
      [ Get yours ]
    </Link>
  ) : (
    <Link className="wr-btn" params={{ user: viewerLogin, year }} to="/$user/wrapped/$year">
      [ See yours ]
    </Link>
  );
}

export { loadWrappedPage, Route, wrappedHead };
