import type { ProfileDailyResponse, ProfileInsightsResponse } from "@nightmaxxing/api-contract";
import { describe, expect, it } from "vite-plus/test";

import {
  activityLevel,
  buildWrappedSummary,
  featuredWrappedYear,
  isWrappedOpen,
  isWrappedSeason,
  parseWrappedYear,
  wrappedDescription,
  wrappedMetrics,
  wrappedOgImageUrl,
  wrappedOgVersion,
  wrappedUrl,
} from "./wrapped";
import { modelVendor } from "./wrapped-persona";
import { addDays } from "./dates";

type Row = ProfileDailyResponse["days"][number];

const NOW = new Date("2026-12-25T12:00:00Z");

function row(date: string, overrides: Partial<Row> = {}): Row {
  return {
    date,
    key: "claude-opus-5-5",
    outputTokens: 10,
    source: "claude",
    spendUsd: 1,
    totalTokens: 100,
    ...overrides,
  };
}

function days(first: string, count: number, make: (date: string, index: number) => Row[]): Row[] {
  return Array.from({ length: count }, (_, index) => make(addDays(first, index), index)).flat();
}

function insights(
  totals: Partial<ProfileInsightsResponse["totals"]> = {},
): ProfileInsightsResponse {
  return {
    agents: [],
    longestStreakDays: 0,
    peakDay: null,
    range: { firstDate: "2026-01-01", lastDate: "2026-12-26" },
    spendRank: null,
    topModel: null,
    totals: {
      activeDays: 0,
      cacheCreationTokens: 10,
      cacheReadTokens: 80,
      inputTokens: 10,
      outputTokens: 5,
      spendUsd: 0,
      totalTokens: 0,
      ...totals,
    },
  };
}

function summarize(rows: Row[], leaderboardRank: number | null = 1, now = NOW, year = 2026) {
  return buildWrappedSummary({
    daily: {
      days: rows,
      leaderboardRank,
      range: { firstDate: `${year}-01-01`, lastDate: `${year}-12-31` },
    },
    identity: { avatarUrl: null, login: "alex" },
    insights: insights(),
    now,
    year,
  });
}

describe("Wrapped years", () => {
  it("accepts 2024 up to the running year", () => {
    expect(parseWrappedYear("2024", NOW)).toBe(2024);
    expect(parseWrappedYear("2026", NOW)).toBe(2026);
    for (const invalid of ["2023", "2027", "26", "2026-12", "20260", "wrapped", ""]) {
      expect(parseWrappedYear(invalid, NOW)).toBeNull();
    }
  });

  it("features the year that just ended through January", () => {
    expect(featuredWrappedYear(NOW)).toBe(2026);
    expect(featuredWrappedYear(new Date("2027-01-31T23:00:00Z"))).toBe(2026);
    expect(featuredWrappedYear(new Date("2027-02-01T00:00:00Z"))).toBe(2027);
  });

  it("is in season in December and January only", () => {
    expect(isWrappedSeason(new Date("2026-11-30T23:59:00Z"))).toBe(false);
    expect(isWrappedSeason(new Date("2026-12-01T00:00:00Z"))).toBe(true);
    expect(isWrappedSeason(new Date("2027-01-31T00:00:00Z"))).toBe(true);
    expect(isWrappedSeason(new Date("2027-02-01T00:00:00Z"))).toBe(false);
  });

  it("stays open until December 31 is over west of UTC too", () => {
    expect(isWrappedOpen(2026, NOW)).toBe(true);
    expect(isWrappedOpen(2026, new Date("2027-01-01T12:00:00Z"))).toBe(true);
    expect(isWrappedOpen(2026, new Date("2027-01-02T00:00:00Z"))).toBe(false);
    expect(isWrappedOpen(2025, NOW)).toBe(false);
  });
});

describe("Wrapped summary", () => {
  it("counts zero-token rows that carry a cost, like the insights endpoint", () => {
    const summary = summarize([
      row("2026-06-01"),
      row("2026-06-02", { outputTokens: 0, spendUsd: 86.5, totalTokens: 0 }),
      row("2026-06-03"),
    ]);

    expect(summary.totalSpendUsd).toBeCloseTo(88.5);
    expect(summary.activeDays).toBe(3);
    expect(summary.longestStreakDays).toBe(3);
  });

  it("adds the cache rate, token kinds and first recorded day", () => {
    const summary = summarize([row("2026-04-24"), row("2026-05-01")]);

    expect(summary.cacheHitRate).toBe(80);
    expect(summary.tokenKinds).toEqual({ cacheRead: 80, cacheWrite: 10, input: 10, output: 5 });
    expect(summary.firstDate).toBe("2026-04-24");
    expect(summary.open).toBe(true);
  });

  it("shows a rank only on the podium and only with spend", () => {
    const rows = [row("2026-06-01")];

    expect(summarize(rows, 3).rank).toBe(3);
    expect(summarize(rows, 4).rank).toBeNull();
    expect(summarize(rows, null).rank).toBeNull();
    expect(summarize([row("2026-06-01", { spendUsd: 0 })], 1).rank).toBeNull();
  });

  it("survives a year without usage and one without spend", () => {
    const empty = summarize([]);
    expect(empty.activeDays).toBe(0);
    expect(empty.firstDate).toBeNull();
    expect(empty.persona.id).toBe("builder");
    expect(wrappedDescription(empty)).toBe("No usage synced for alex in 2026.");

    const tokenless = summarize([row("2026-06-01", { spendUsd: 2, totalTokens: 0 })]);
    expect(tokenless.agents[0]?.sharePct).toBe(0);
    expect(tokenless.modelsByTokens[0]?.sharePct).toBe(0);
    expect(JSON.stringify(tokenless)).not.toContain("null,null");

    const free = summarize([row("2026-06-01", { spendUsd: 0 })]);
    expect(wrappedDescription(free)).toBe("alex used 100 tokens in 2026 so far: 1 active day.");
  });

  it("ranks models by tokens for views that hide spend", () => {
    const summary = summarize([
      row("2026-06-01", { key: "pricey", spendUsd: 50, totalTokens: 10 }),
      row("2026-06-01", { key: "free-local", spendUsd: 0, totalTokens: 990 }),
    ]);

    expect(summary.models[0]?.model).toBe("pricey");
    expect(summary.modelsByTokens[0]).toMatchObject({ model: "free-local", sharePct: 99 });
  });

  it("covers a leap year", () => {
    const summary = summarize([row("2024-02-29"), row("2024-03-01")], 1, NOW, 2024);

    expect(summary.daysInYear).toBe(366);
    expect(summary.longestStreakDays).toBe(2);
    expect(summary.open).toBe(false);
  });
});

describe("Wrapped persona", () => {
  it("names the vendor behind a model", () => {
    expect(modelVendor("claude-opus-5-5")).toBe("anthropic");
    expect(modelVendor("gpt-5.3-codex")).toBe("openai");
    expect(modelVendor("gemini-3-pro")).toBe("google");
    expect(modelVendor("qwen3-coder")).toBe("qwen3");
  });

  it("needs enough days before anything stands out, and says so", () => {
    const { persona } = summarize(days("2026-06-01", 9, (date) => [row(date)]));

    expect(persona.id).toBe("builder");
    expect(persona.detail).toBe("is just getting started, with 9 active days.");
    expect(summarize([row("2026-06-01")]).persona.detail).toContain("1 active day.");
  });

  it("rewards the longest streak", () => {
    const { persona } = summarize(days("2026-03-02", 80, (date) => [row(date)]));

    expect(persona.id).toBe("marathoner");
    expect(persona.detail).toBe("kept going for 80 days in a row.");
  });

  it("spots weekend work", () => {
    // Saturdays and Sundays from 2026-06-06.
    const weekends = days("2026-06-06", 56, (date, index) => (index % 7 < 2 ? [row(date)] : []));

    expect(summarize(weekends).persona.id).toBe("weekender");
  });

  it("does not call upgrades within one vendor hopping", () => {
    const models = ["claude-opus-5", "claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"];
    const rows = models.flatMap((key, month) =>
      days(`2026-0${month + 3}-03`, 5, (date) => [row(date, { key })]),
    );

    expect(summarize(rows).persona.id).not.toBe("hopper");
  });

  it("spots switching between vendors", () => {
    const models = ["claude-opus-5", "gpt-5.3-codex", "gemini-3-pro", "grok-5"];
    const rows = models.flatMap((key, month) =>
      days(`2026-0${month + 3}-03`, 5, (date) => [row(date, { key })]),
    );

    expect(summarize(rows).persona.id).toBe("hopper");
  });

  it("spots several agents on the same day", () => {
    const rows = days("2026-06-01", 40, (date, index) =>
      index % 4 === 3 ? [] : [row(date), row(date, { key: "gpt-5.3-codex", source: "codex" })],
    );

    expect(summarize(rows).persona.id).toBe("orchestrator");
  });
});

describe("Wrapped sharing", () => {
  it("keeps four figures on the card with and without spend", () => {
    const summary = summarize([row("2026-06-01")]);

    expect(wrappedMetrics(summary).map((metric) => metric.label)).toEqual([
      "Total tokens",
      "API-equiv. spend",
      "Active days",
      "Longest streak",
    ]);
    const hidden = wrappedMetrics(summary, false);
    expect(hidden).toHaveLength(4);
    expect(JSON.stringify(hidden)).not.toContain("$");
    // Only free or unpriced models: "$0.00" would say nothing.
    expect(wrappedMetrics(summarize([row("2026-06-01", { spendUsd: 0 })]))).toEqual(hidden);
  });

  it("versions the preview image by what it shows", () => {
    const base = summarize([row("2026-06-01"), row("2026-07-01")]);
    const same = summarize([row("2026-06-01"), row("2026-07-01")]);
    const moved = summarize([row("2026-06-01"), row("2026-07-02")]);

    expect(wrappedOgVersion(base)).toMatch(/^wrapped-2026-[0-9a-f]{8}-s\d+$/);
    expect(wrappedOgVersion(same)).toBe(wrappedOgVersion(base));
    expect(wrappedOgVersion(moved)).not.toBe(wrappedOgVersion(base));
    expect(wrappedOgImageUrl(base, "https://example.com")).toBe(
      `https://example.com/og/wrapped/alex/2026.png?v=${wrappedOgVersion(base)}`,
    );
  });

  it("links to the page, with a scene when one was picked", () => {
    expect(wrappedUrl("alex b", 2026, undefined, "https://example.com")).toBe(
      "https://example.com/alex%20b/wrapped/2026",
    );
    expect(wrappedUrl("alex", 2026, "earthrise", "https://example.com")).toBe(
      "https://example.com/alex/wrapped/2026?scene=earthrise",
    );
  });

  it("levels activity from none to the busiest day", () => {
    expect([0, 1, 30, 60, 100].map((tokens) => activityLevel(tokens, 100))).toEqual([
      0, 1, 3, 4, 4,
    ]);
    expect(activityLevel(5, 0)).toBe(0);
  });
});
