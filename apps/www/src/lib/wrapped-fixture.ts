import type { ProfileDailyResponse, ProfileInsightsResponse } from "@nightmaxxing/api-contract";

import { buildWrappedSummary, type WrappedSummary } from "./wrapped";

/** A small but complete year for component and route tests. */

const FIXTURE_NOW = new Date("2026-12-25T12:00:00Z");

const FIXTURE_DAILY: ProfileDailyResponse = {
  days: [
    ["2026-04-24", "claude", "claude-opus-5", 4_000_000, 4],
    ["2026-08-09", "claude", "claude-sonnet-5-5", 9_000_000, 7],
    ["2026-08-10", "claude", "claude-sonnet-5-5", 11_000_000, 9],
    ["2026-08-10", "codex", "gpt-5.3-codex", 6_000_000, 3],
    ["2026-08-11", "codex", "gpt-5.3-codex", 2_000_000, 1],
  ].map(([date, source, key, totalTokens, spendUsd]) => ({
    date: String(date),
    key: String(key),
    outputTokens: 1000,
    source: String(source),
    spendUsd: Number(spendUsd),
    totalTokens: Number(totalTokens),
  })),
  leaderboardRank: 2,
  range: { firstDate: "2026-01-01", lastDate: "2026-12-26" },
};

const FIXTURE_INSIGHTS: ProfileInsightsResponse = {
  agents: [],
  longestStreakDays: 3,
  peakDay: { date: "2026-08-10", spendUsd: 12 },
  range: FIXTURE_DAILY.range,
  spendRank: 2,
  topModel: null,
  totals: {
    activeDays: 4,
    cacheCreationTokens: 2_000_000,
    cacheReadTokens: 28_000_000,
    inputTokens: 1_900_000,
    outputTokens: 5000,
    spendUsd: 24,
    totalTokens: 32_000_000,
  },
};

function wrappedFixture(
  overrides: { daily?: ProfileDailyResponse; login?: string; now?: Date; year?: number } = {},
): WrappedSummary {
  return buildWrappedSummary({
    daily: overrides.daily ?? FIXTURE_DAILY,
    identity: { avatarUrl: null, login: overrides.login ?? "alice" },
    insights: FIXTURE_INSIGHTS,
    now: overrides.now ?? FIXTURE_NOW,
    year: overrides.year ?? 2026,
  });
}

export { FIXTURE_DAILY, FIXTURE_INSIGHTS, FIXTURE_NOW, wrappedFixture };
