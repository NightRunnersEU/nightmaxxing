import { Data, Effect, Option } from "effect";
import { Argument, Command, Flag } from "effect/cli";
import type { AuthUser } from "@nightmaxxing/api-contract";

import { apiFailureMessage, ME_RETRY_POLICY, withApiRetry } from "../api-failure";
import { isUnauthorizedError } from "../auth-validation";
import { booleanFlag } from "../flags";
import { humanFrame, humanSpinner, shouldUseClack, supportsUnicode, writeJson } from "../output";
import { renderRows, type ColorMode } from "../recap/canvas";
import { cardLines, drawCard, fittingUrl, MIN_CARD_COLS, MIN_CARD_ROWS } from "../recap/card";
import { playRecap, stdoutScreen, type RecapScreen } from "../recap/player";
import { loadTerminalScene } from "../recap/scene";
import {
  buildWrappedSummary,
  featuredWrappedYear,
  FIRST_WRAPPED_YEAR,
  parseWrappedYear,
  yearBounds,
  type SceneId,
  type WrappedSummary,
} from "../recap/wrapped";
import { ApiClientService, ConfigService, ConsoleService } from "../services";
import type { NightmaxxingApiClient } from "../services/api-client";
import { NotLoggedInError } from "./whoami";

/**
 * `nightmaxxing recap [year]`: the website's Wrapped in the terminal. In a
 * terminal that can, it plays full screen and leaves the card behind; else it
 * prints the card, or plain lines (see recapView). `nightmaxxing 2026` is
 * short for `nightmaxxing recap 2026` (see entrypoint.ts).
 */

interface RecapOptions {
  json: boolean;
  /** Clock for the default year; tests pin it. */
  now?: (() => Date) | undefined;
  /** Where the animation is drawn; stdout unless a test watches it. */
  screen?: RecapScreen | undefined;
  /** Print the card without playing it. */
  still: boolean;
  /** What the terminal can do; tests pin it. */
  terminal?: TerminalAbilities | undefined;
  /** As typed; the featured year when unset. */
  year?: string | undefined;
}

interface TerminalAbilities {
  /** Colours: 24-bit, the xterm palette, or too few for the card. */
  colors: ColorMode | null;
  columns: number;
  /** stdout and stderr are a terminal where decoration is welcome (not CI, NO_COLOR or dumb). */
  decorated: boolean;
  /** Single keys can be read, so the player can be left. */
  keys: boolean;
  /** stdout is a terminal at all, not a pipe or a file. */
  tty: boolean;
  rows: number;
  unicode: boolean;
}

/** `play` is the animation, `card` the drawn card, `lines` plain text. */
type RecapView = "card" | "lines" | "play";

class RecapError extends Data.TaggedError("RecapError")<{
  readonly cause: unknown;
}> {
  override get message() {
    return apiFailureMessage(
      "failed to fetch your recap",
      this.cause,
      "check your network and try again",
    );
  }
}

class InvalidRecapYearError extends Data.TaggedError("InvalidRecapYearError")<{
  readonly latest: number;
  readonly year: string;
}> {
  override get message() {
    return `error: no recap for ${JSON.stringify(this.year)}\nhint: pick a year from ${FIRST_WRAPPED_YEAR} to ${this.latest}`;
  }
}

const recapCommand = Command.make(
  "recap",
  {
    json: booleanFlag("json").pipe(Flag.withDescription("Output machine-readable JSON")),
    still: booleanFlag("still").pipe(Flag.withDescription("Print the card without the animation")),
    year: Argument.String("year").pipe(
      Argument.withDescription(
        "The year to show, like 2026 (default: the current one; in January, the one that just ended)",
      ),
      Argument.optional,
    ),
  },
  ({ json, still, year }) => recapEffect({ json, still, year: Option.getOrUndefined(year) }),
).pipe(
  Command.withDescription("Show your year in AI coding as ASCII art (short: nightmaxxing 2026)"),
);

function recapEffect(options: RecapOptions) {
  return Effect.gen(function* () {
    const output = yield* Effect.service(ConsoleService);
    const terminal = options.terminal ?? terminalAbilities();
    // In a file or a pipe the card stands alone, without progress lines.
    const progress = { json: options.json, silent: !terminal.tty };
    const { page, summary } = yield* humanFrame("Recap", progress, fetchRecap(options, progress));

    if (options.json) {
      yield* writeJson(recapReport(summary, page));
      return;
    }
    if (summary.activeDays === 0) {
      yield* Effect.sync(() =>
        output.log(
          `No usage synced for ${summary.year}${summary.open ? " yet; run nightmaxxing sync to add yours" : ""}`,
        ),
      );
      return;
    }

    const { colors } = terminal;
    const view = recapView(terminal, options.still);
    const printLines = (cols: number) =>
      Effect.sync(() =>
        output.log(cardLines(summary, { cols, unicode: terminal.unicode, url: page }).join("\n")),
      );
    if (view === "lines" || colors === null) {
      return yield* printLines(terminal.columns);
    }

    // A scene picked with the arrows travels with the link, where it fits.
    const urls = (id: SceneId) =>
      id === summary.persona.scene ? [page] : [`${page}?scene=${id}`, page];
    const { scene, sceneId, seconds } =
      view === "play"
        ? yield* playRecap({ colors, screen: options.screen ?? stdoutScreen, summary, urls })
        : {
            scene: yield* Effect.promise(() => loadTerminalScene(summary.persona.scene)),
            sceneId: summary.persona.scene,
            seconds: 0,
          };
    // The window may have changed size while it played.
    const { columns, rows } = options.terminal ?? terminalAbilities();
    if (columns < MIN_CARD_COLS) {
      return yield* printLines(columns);
    }
    const links = urls(sceneId);
    const card = drawCard({ colors, cols: columns, rows, scene, seconds, summary, urls: links });
    yield* Effect.sync(() => {
      output.log(renderRows(card, colors).join("\n"));
      if (fittingUrl(links, columns) === null) {
        output.log(page);
      }
    });
  });
}

/** The signed-in user's year, from the same reads as the website's Wrapped page. */
function fetchRecap(options: RecapOptions, progress: { json: boolean; silent: boolean }) {
  return Effect.gen(function* () {
    const now = (options.now ?? (() => new Date()))();
    const year =
      options.year === undefined ? featuredWrappedYear(now) : parseWrappedYear(options.year, now);
    if (year === null) {
      return yield* Effect.fail(
        new InvalidRecapYearError({ latest: now.getUTCFullYear(), year: options.year ?? "" }),
      );
    }

    const config = yield* Effect.service(ConfigService);
    const clients = yield* Effect.service(ApiClientService);
    const stored = yield* config.readConfig();
    if (stored.token === undefined) {
      return yield* Effect.fail(new NotLoggedInError());
    }
    const client = yield* clients.make({ baseUrl: stored.apiUrl, token: stored.token });
    const spinner = yield* humanSpinner(`Fetching your ${year}`, progress);

    return yield* Effect.gen(function* () {
      const user = yield* fetchUser(client);
      const summary = yield* fetchSummary(client, user, year, now);
      yield* Effect.sync(() => spinner.stop(`Your ${year}, ${user.login}`));

      return { page: recapPageUrl(stored.wwwUrl, user.login, year), summary };
    }).pipe(Effect.tapError(() => Effect.sync(() => spinner.error("Could not fetch your recap"))));
  });
}

/** The year on the website; joined like the links of `stats`, so any configured address works. */
function recapPageUrl(wwwUrl: string, login: string, year: number): string {
  return `${wwwUrl.replace(/\/$/, "")}/${encodeURIComponent(login)}/wrapped/${year}`;
}

function fetchUser(client: NightmaxxingApiClient) {
  return withApiRetry(() => client.me.me(), ME_RETRY_POLICY).pipe(
    Effect.map(({ user }) => user),
    Effect.mapError(({ cause }) =>
      isUnauthorizedError(cause) ? new NotLoggedInError() : new RecapError({ cause }),
    ),
  );
}

function fetchSummary(client: NightmaxxingApiClient, user: AuthUser, year: number, now: Date) {
  const { avatarUrl, login } = user;
  const params = { login };
  const range = yearBounds(year);
  const toRecapError = ({ cause }: { cause: unknown }) => new RecapError({ cause });

  return Effect.all(
    [
      withApiRetry(
        () => client.profiles.daily({ params, query: { groupBy: "sourceModel", ...range } }),
        ME_RETRY_POLICY,
      ).pipe(Effect.mapError(toRecapError)),
      withApiRetry(() => client.insights.profile({ params, query: range }), ME_RETRY_POLICY).pipe(
        Effect.mapError(toRecapError),
      ),
    ],
    { concurrency: "unbounded" },
  ).pipe(
    Effect.map(([daily, insights]) =>
      buildWrappedSummary({ daily, identity: { avatarUrl, login }, insights, now, year }),
    ),
  );
}

/**
 * The `--json` report. Chosen field by field: the summary is the website's own
 * type, and scripts must not break when it changes.
 */
function recapReport(summary: WrappedSummary, url: string) {
  const { persona } = summary;

  return {
    activeDays: summary.activeDays,
    agents: summary.agents.map(({ sharePct, source, totalTokens }) => ({
      sharePct,
      source,
      totalTokens,
    })),
    cacheHitRatePct: summary.cacheHitRate,
    login: summary.login,
    longestStreakDays: summary.longestStreakDays,
    models: summary.models.map(({ model, spendUsd, totalTokens }) => ({
      model,
      spendUsd,
      totalTokens,
    })),
    monthlyTokens: summary.monthlyTokens,
    open: summary.open,
    persona: { detail: persona.detail, id: persona.id, name: persona.name },
    spendUsd: summary.totalSpendUsd,
    totalTokens: summary.totalTokens,
    url,
    year: summary.year,
  };
}

function recapView(terminal: TerminalAbilities, still: boolean): RecapView {
  const { colors, columns, decorated, keys, rows, tty, unicode } = terminal;
  if (!tty || !decorated || !unicode || colors === null || columns < MIN_CARD_COLS) {
    return "lines";
  }

  return still || !keys || rows < MIN_CARD_ROWS ? "card" : "play";
}

function terminalAbilities(): TerminalAbilities {
  const { stdin, stdout } = process;

  return {
    colors: colorMode(process.env, () => stdout.getColorDepth()),
    columns: stdout.columns ?? MIN_CARD_COLS,
    decorated: shouldUseClack(),
    keys: stdin.isTTY === true && typeof stdin.setRawMode === "function",
    rows: stdout.rows ?? MIN_CARD_ROWS,
    tty: stdout.isTTY === true,
    unicode: supportsUnicode(),
  };
}

/** COLORTERM first: Node reports 256 colours for every Terminal.app, also the newer 24-bit ones. */
function colorMode(env: Record<string, string | undefined>, depth: () => number): ColorMode | null {
  // GNU screen passes on the outer terminal's variables, but misreads its colours.
  if (env["TERM"]?.startsWith("screen") === true && env["TMUX"] === undefined) {
    return null;
  }
  const colorTerm = env["COLORTERM"];
  if (colorTerm === "truecolor" || colorTerm === "24bit") {
    return "rgb";
  }
  // Only a terminal has a colour depth.
  if (process.stdout.isTTY !== true) {
    return null;
  }
  const bits = depth();

  return bits >= 24 ? "rgb" : bits >= 8 ? "256" : null;
}

export {
  colorMode,
  InvalidRecapYearError,
  recapCommand,
  recapEffect,
  RecapError,
  recapPageUrl,
  recapReport,
  recapView,
};

export type { RecapOptions, RecapView, TerminalAbilities };
