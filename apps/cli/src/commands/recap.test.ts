import { NodeServices } from "@effect/platform-node";
import { Cause, Effect, Exit, Layer, Option, Queue, Terminal } from "effect";
import { UserId, type AuthUser } from "@nightmaxxing/api-contract";
import { describe, expect, it } from "vite-plus/test";

import { wrappedUrl } from "../../../www/src/lib/wrapped";
import { FIXTURE_DAILY, FIXTURE_INSIGHTS } from "../../../www/src/lib/wrapped-fixture";
import { ENTER_SCREEN, LEAVE_SCREEN } from "../recap/player";
import { makeStubApiClient, type StubResponse } from "../testing/stub-api-client";
import {
  ApiClientService,
  type CliConfig,
  ClockService,
  ConfigService,
  ConsoleService,
} from "../services";
import {
  colorMode,
  InvalidRecapYearError,
  recapEffect,
  RecapError,
  recapPageUrl,
  recapView,
  type RecapOptions,
  type TerminalAbilities,
} from "./recap";
import { NotLoggedInError } from "./whoami";

const user: AuthUser = { avatarUrl: null, id: UserId.make("user_123"), login: "alice", name: null };

const config: CliConfig = {
  apiUrl: "https://api.nightmaxxing.test",
  token: "tmx_test",
  wwwUrl: "https://nightmaxxing.test/",
};

const responses: Record<string, StubResponse> = {
  "GET /me": { body: { user }, status: 200 },
  "GET /profiles/alice/daily": { body: FIXTURE_DAILY, status: 200 },
  "GET /profiles/alice/insights": { body: FIXTURE_INSIGHTS, status: 200 },
};

const emptyYear: Record<string, StubResponse> = {
  ...responses,
  "GET /profiles/alice/daily": { body: { ...FIXTURE_DAILY, days: [] }, status: 200 },
};

const fullTerminal: TerminalAbilities = {
  colors: "rgb",
  columns: 100,
  decorated: true,
  keys: true,
  rows: 34,
  tty: true,
  unicode: true,
};

const pipe: TerminalAbilities = { ...fullTerminal, colors: null, decorated: false, tty: false };

const now = () => new Date("2026-12-25T12:00:00Z");

/** A terminal where the right arrow and then q have been pressed. */
const typedTerminal = Terminal.make({
  columns: Effect.succeed(100),
  display: () => Effect.void,
  readInput: Effect.gen(function* () {
    const keys = yield* Queue.make<Terminal.UserInput, Cause.Done>();
    for (const name of ["right", "q"]) {
      const key = { ctrl: false, meta: false, name, shift: false };
      Queue.offerUnsafe(keys, { input: Option.none(), key });
    }
    return keys;
  }),
  readLine: Effect.die("not used"),
  rows: Effect.succeed(34),
});

async function run(
  options: Partial<RecapOptions> = {},
  api: { responses?: Record<string, StubResponse>; stored?: CliConfig } = {},
) {
  const logs: string[] = [];
  const errors: string[] = [];
  const requests: string[] = [];
  const stored = api.stored ?? config;
  const layer = Layer.mergeAll(
    Layer.succeed(ApiClientService)({
      make: () => makeStubApiClient(api.responses ?? responses, requests),
    }),
    Layer.succeed(ClockService)({ sleep: () => Effect.void }),
    Layer.succeed(ConfigService)({
      clearToken: () => Effect.succeed({ config: stored, token: stored.token, tokenCleared: true }),
      ensureDeviceId: () => Effect.succeed("device_123"),
      hasEnvToken: () => Effect.succeed(false),
      readConfig: () => Effect.succeed(stored),
      writeToken: () => Effect.succeed(stored),
    }),
    Layer.succeed(ConsoleService)({
      error: (message?: unknown) => {
        errors.push(String(message));
      },
      log: (message?: unknown) => {
        logs.push(String(message));
      },
    }),
    NodeServices.layer,
  ).pipe(Layer.merge(Layer.succeed(Terminal.Terminal)(typedTerminal)));
  const exit = await Effect.runPromiseExit(
    recapEffect({ json: false, now, still: false, terminal: pipe, ...options }).pipe(
      Effect.provide(layer),
    ),
  );

  return {
    errors,
    exit,
    failure: Exit.isFailure(exit) && Cause.squash(exit.cause),
    logs,
    requests,
  };
}

describe("recapEffect", () => {
  it("prints only the card into a pipe, linking to the configured website", async () => {
    const { errors, exit, logs } = await run();

    expect(Exit.isSuccess(exit)).toBe(true);
    expect(errors).toEqual([]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^@alice - 2026 Wrapped so far\nThe Builder: /);
    expect(logs[0]).toMatch(/\nhttps:\/\/nightmaxxing\.test\/alice\/wrapped\/2026$/);
  });

  it("draws the still card in colour, as one block of whole rows", async () => {
    const { logs } = await run({ still: true, terminal: fullTerminal });
    const rows = logs.at(-1)?.split("\n") ?? [];

    expect(rows).toHaveLength(33);
    expect(rows.every((row) => row.startsWith("\x1b[0") && row.endsWith("\x1b[0m"))).toBe(true);
  });

  it("plays, then leaves the card behind with the scene that was picked", async () => {
    const writes: string[] = [];
    const screen = {
      busy: false,
      columns: 100,
      rows: 34,
      write: (text: string) => {
        writes.push(text);
      },
    };
    const { exit, logs } = await run({ screen, terminal: fullTerminal });

    expect(Exit.isSuccess(exit)).toBe(true);
    expect([writes[0], writes.at(-1)]).toEqual([ENTER_SCREEN, LEAVE_SCREEN]);
    // The Builder opens with the first scene; this is the second.
    expect(logs.at(-1)).toContain("https://nightmaxxing.test/alice/wrapped/2026?scene=tokyo-rain");
  });

  it("prints a link too long for the card under it", async () => {
    const wwwUrl = `https://${"preview-".repeat(12)}.nightmaxxing.test`;
    const { logs } = await run(
      { still: true, terminal: fullTerminal },
      { stored: { ...config, wwwUrl } },
    );

    expect(logs.at(-1)).toBe(`${wwwUrl}/alice/wrapped/2026`);
    expect(logs.at(-2)).not.toContain("preview-");
  });

  it("writes a report of its own for --json, not the website's summary", async () => {
    const { logs } = await run({ json: true, terminal: fullTerminal, year: "2026" });

    expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0] ?? "")).toEqual({
      activeDays: 4,
      agents: [
        { sharePct: 75, source: "claude", totalTokens: 24_000_000 },
        { sharePct: 25, source: "codex", totalTokens: 8_000_000 },
      ],
      cacheHitRatePct: expect.closeTo(87.77, 2),
      login: "alice",
      longestStreakDays: 3,
      models: [
        { model: "claude-sonnet-5-5", spendUsd: 16, totalTokens: 20_000_000 },
        { model: "gpt-5.3-codex", spendUsd: 4, totalTokens: 8_000_000 },
        { model: "claude-opus-5", spendUsd: 4, totalTokens: 4_000_000 },
      ],
      monthlyTokens: [0, 0, 0, 4_000_000, 0, 0, 0, 28_000_000, 0, 0, 0, 0],
      open: true,
      persona: {
        detail: "is just getting started, with 4 active days.",
        id: "builder",
        name: "The Builder",
      },
      spendUsd: 24,
      totalTokens: 32_000_000,
      url: "https://nightmaxxing.test/alice/wrapped/2026",
      year: 2026,
    });
  });

  it("opens the year that just ended in January", async () => {
    const { logs } = await run({ json: true, now: () => new Date("2027-01-09T12:00:00Z") });

    expect(JSON.parse(logs[0] ?? "")).toMatchObject({ open: false, year: 2026 });
  });

  it("says so when the year has no usage", async () => {
    const running = await run({ terminal: fullTerminal }, { responses: emptyYear });
    const past = await run({ year: "2025" }, { responses: emptyYear });

    expect(running.logs.at(-1)).toBe(
      "No usage synced for 2026 yet; run nightmaxxing sync to add yours",
    );
    expect(past.logs).toEqual(["No usage synced for 2025"]);
  });

  it.each(["1999", "2027", "26", "soon"])("rejects %s before any request", async (year) => {
    const { failure, requests } = await run({ year });

    expect(failure).toBeInstanceOf(InvalidRecapYearError);
    expect(String(failure)).toContain("pick a year from 2024 to 2026");
    expect(requests).toEqual([]);
  });

  it("needs a login, stored and still accepted", async () => {
    const signedOut = await run({}, { stored: { ...config, token: undefined } });
    const revoked = await run(
      {},
      {
        responses: {
          "GET /me": { body: { _tag: "Unauthorized", message: "Sign in required." }, status: 401 },
        },
      },
    );

    expect(signedOut.failure).toBeInstanceOf(NotLoggedInError);
    expect(signedOut.requests).toEqual([]);
    expect(revoked.failure).toBeInstanceOf(NotLoggedInError);
  });

  it("names the failure when a read fails", async () => {
    const { failure } = await run(
      {},
      { responses: { ...responses, "GET /profiles/alice/daily": { status: 503 } } },
    );

    expect(failure).toBeInstanceOf(RecapError);
    expect(String(failure)).toContain("failed to fetch your recap");
  });
});

describe("recapPageUrl", () => {
  it("is the website's own link, and joins any configured address", () => {
    expect(recapPageUrl("https://maxxing.nrght.eu", "a b", 2026)).toBe(wrappedUrl("a b", 2026));
    expect(recapPageUrl("https://example.test/sub/", "alice", 2026)).toBe(
      "https://example.test/sub/alice/wrapped/2026",
    );
    expect(recapPageUrl("localhost", "alice", 2026)).toBe("localhost/alice/wrapped/2026");
  });
});

describe("recapView", () => {
  it("plays only where it can be seen and left", () => {
    expect(recapView(fullTerminal, false)).toBe("play");
    expect(recapView(fullTerminal, true)).toBe("card");
    expect(recapView({ ...fullTerminal, keys: false }, false)).toBe("card");
    expect(recapView({ ...fullTerminal, rows: 23 }, false)).toBe("card");
  });

  it.each([
    { columns: 79 },
    { colors: null },
    { decorated: false },
    { tty: false },
    { unicode: false },
  ])("prints lines with %j", (missing) => {
    expect(recapView({ ...fullTerminal, ...missing }, false)).toBe("lines");
    expect(recapView({ ...fullTerminal, ...missing }, true)).toBe("lines");
  });
});

describe("colorMode", () => {
  it("trusts COLORTERM over the reported depth", () => {
    const original = process.stdout.isTTY;
    Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: true });
    try {
      expect([
        colorMode({ COLORTERM: "truecolor" }, () => 8),
        colorMode({}, () => 24),
        colorMode({ COLORTERM: "" }, () => 8),
        colorMode({}, () => 4),
        // GNU screen, and tmux, which may use the same TERM.
        colorMode({ COLORTERM: "truecolor", TERM: "screen" }, () => 24),
        colorMode({ COLORTERM: "truecolor", TERM: "screen-256color", TMUX: "/tmp/t" }, () => 8),
      ]).toEqual(["rgb", "rgb", "256", null, null, "rgb"]);
    } finally {
      Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: original });
    }
  });
});
