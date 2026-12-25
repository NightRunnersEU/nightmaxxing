import { MIN_USAGE_DATE_KEY, utcDayKey } from "@nightmaxxing/api-contract";
import type {
  ProfileDailyResponse,
  ProfileIdentityResponse,
  ProfileInsightsResponse,
} from "@nightmaxxing/api-contract";
import type { SceneId } from "../components/wrapped/scene-ids";
import { formatInteger, formatPercent, formatTokens, formatUsd, percentOf } from "./format";
import { ogFingerprint } from "./og";
import { buildRecapSummary, type RecapSummary } from "./recap";
import { SITE_ORIGIN } from "./site";
import { wrappedPersona, type Persona } from "./wrapped-persona";

/**
 * Wrapped (Nightmaxxing): one calendar year of a profile's usage, as a page
 * with a story, a downloadable card and a link preview. Everything shown comes
 * from one `WrappedSummary`, built once per load, so the cover, the story, the
 * card and the preview can never disagree. The figures themselves are
 * upstream's Recap (lib/recap.ts) plus the cache figures and a persona.
 */

interface WrappedSummary extends RecapSummary {
  /** Percentage (0-100) of prompt tokens read from cache; null without prompts. */
  cacheHitRate: number | null;
  /** First recorded day of the year: how far back the synced logs reach. */
  firstDate: string | null;
  /** The year is still running (or syncs for its last days are still arriving). */
  open: boolean;
  persona: Persona;
  /** Rank by spend among public profiles, only when it is worth showing. */
  rank: number | null;
  tokenKinds: { cacheRead: number; cacheWrite: number; input: number; output: number };
}

type WrappedFormat = "post" | "story" | "wide";

const FIRST_WRAPPED_YEAR = Number(MIN_USAGE_DATE_KEY.slice(0, 4));
/** With a small community a rank past the podium mostly says "near the bottom". */
const LOWEST_SHOWN_RANK = 3;
/** Bump when the card's look changes, so cached preview images refresh. */
const WRAPPED_STYLE_VERSION = 1;

/** Pixel size of each card, as exported. */
const WRAPPED_FORMATS = {
  post: { height: 1350, label: "Post", width: 1080 },
  story: { height: 1920, label: "Story", width: 1080 },
  wide: { height: 630, label: "Wide", width: 1200 },
} as const satisfies Record<WrappedFormat, { height: number; label: string; width: number }>;

function currentYear(now: Date): number {
  return Number(utcDayKey(now).slice(0, 4));
}

/** The year in a URL segment, or null unless it is one Wrapped exists for. */
function parseWrappedYear(value: string, now: Date): number | null {
  const year = /^\d{4}$/.test(value) ? Number(value) : null;

  return year !== null && year >= FIRST_WRAPPED_YEAR && year <= currentYear(now) ? year : null;
}

/**
 * The year links point at: the running one, except in January, when everyone
 * means the year that just ended.
 */
function featuredWrappedYear(now: Date): number {
  return currentYear(now) - (utcDayKey(now).slice(5, 7) === "01" ? 1 : 0);
}

/** Wrapped is announced site-wide in December and January. */
function isWrappedSeason(now: Date): boolean {
  return ["01", "12"].includes(utcDayKey(now).slice(5, 7));
}

/**
 * Days are device-local, so December 31 is still going west of UTC on
 * January 1; the year counts as open until that day is over too.
 */
function isWrappedOpen(year: number, now: Date): boolean {
  return utcDayKey(now) <= `${year + 1}-01-01`;
}

/** Inclusive day-key bounds of a year, as the API takes them. */
function yearBounds(year: number): { since: string; until: string } {
  return { since: `${year}-01-01`, until: `${year}-12-31` };
}

function buildWrappedSummary({
  daily,
  identity,
  insights,
  now,
  year,
}: {
  /** The year's rows by agent and model. */
  daily: ProfileDailyResponse;
  identity: ProfileIdentityResponse;
  insights: ProfileInsightsResponse;
  now: Date;
  year: number;
}): WrappedSummary {
  // The insights rank is over the same year, so the daily read need not repeat it.
  const recap = buildRecapSummary(
    identity,
    { ...daily, leaderboardRank: insights.spendRank },
    year,
  );
  const open = isWrappedOpen(year, now);
  const { cacheCreationTokens, cacheReadTokens, inputTokens, outputTokens } = insights.totals;
  const promptTokens = inputTokens + cacheCreationTokens + cacheReadTokens;
  const rank = recap.totalSpendUsd > 0 ? recap.leaderboardRank : null;

  return {
    ...recap,
    cacheHitRate: promptTokens === 0 ? null : percentOf(cacheReadTokens, promptTokens),
    firstDate: recap.dailySeries[0]?.date ?? null,
    open,
    persona: wrappedPersona(recap, open),
    rank: rank !== null && rank <= LOWEST_SHOWN_RANK ? rank : null,
    tokenKinds: {
      cacheRead: cacheReadTokens,
      cacheWrite: cacheCreationTokens,
      input: inputTokens,
      output: outputTokens,
    },
  };
}

function wrappedPath(login: string, year: number): string {
  return `/${encodeURIComponent(login)}/wrapped/${year}`;
}

function wrappedUrl(login: string, year: number, scene?: SceneId, origin = SITE_ORIGIN): string {
  const url = new URL(wrappedPath(login, year), origin);
  if (scene !== undefined) {
    url.searchParams.set("scene", scene);
  }

  return url.toString();
}

function wrappedTitle(summary: Pick<WrappedSummary, "login" | "year">): string {
  return `${summary.login}'s ${summary.year} Wrapped`;
}

/** The page's description, and (without spend, when hidden) the text shared with its link. */
function wrappedDescription(summary: WrappedSummary, showSpend = true): string {
  const { activeDays, login, open, totalSpendUsd, totalTokens, year } = summary;
  if (activeDays === 0) {
    return `No usage synced for ${login} in ${year}.`;
  }
  const days = `${formatInteger(activeDays)} active ${activeDays === 1 ? "day" : "days"}`;
  const spend =
    showSpend && totalSpendUsd > 0
      ? ` and ${formatUsd(totalSpendUsd)} of API-equivalent spend`
      : "";

  return `${login} used ${formatTokens(totalTokens)} tokens in ${year}${open ? " so far" : ""}: ${days}${spend}.`;
}

interface WrappedMetric {
  label: string;
  value: string;
}

/**
 * The card's figures, formatted as it shows them. Without spend (hidden, or
 * only free and unpriced models) the cache hit rate takes its place.
 */
function wrappedMetrics(summary: WrappedSummary, wantsSpend = true): WrappedMetric[] {
  const { activeDays, cacheHitRate, longestStreakDays, totalSpendUsd, totalTokens } = summary;
  const showSpend = wantsSpend && totalSpendUsd > 0;
  return [
    { label: "Total tokens", value: formatTokens(totalTokens) },
    ...(showSpend ? [{ label: "API-equiv. spend", value: formatUsd(totalSpendUsd) }] : []),
    { label: "Active days", value: formatInteger(activeDays) },
    {
      label: "Longest streak",
      value: `${formatInteger(longestStreakDays)} ${longestStreakDays === 1 ? "day" : "days"}`,
    },
    ...(showSpend
      ? []
      : [
          {
            label: "Cache hit rate",
            value: cacheHitRate === null ? "—" : wholePercent(cacheHitRate),
          },
        ]),
  ];
}

/** A whole percentage that never rounds a real share away: "<1%", or ">99%" short of all. */
function wholePercent(value: number): string {
  if (value > 0 && value < 1) {
    return "<1%";
  }

  return value > 99 && value < 100 ? ">99%" : formatPercent(value, 0);
}

interface WrappedTopModel {
  model: string;
  /** Percentage of spend, or of tokens when spend is hidden or zero. */
  sharePct: number;
  tokens: string;
}

/** The card's three models: by spend, or by tokens when spend is hidden or zero. */
function wrappedTopModels(
  summary: WrappedSummary,
  showSpend = true,
): { bySpend: boolean; models: WrappedTopModel[] } {
  const bySpend = showSpend && summary.totalSpendUsd > 0;
  const models = (bySpend ? summary.models : summary.modelsByTokens)
    .slice(0, 3)
    .map(({ model, sharePct, totalTokens }) => ({
      model,
      sharePct,
      tokens: formatTokens(totalTokens),
    }));

  return { bySpend, models };
}

/** Heatmap level 0-4 of a day against the year's busiest one. */
function activityLevel(tokens: number, peak: number): number {
  return tokens <= 0 || peak <= 0 ? 0 : Math.max(1, Math.ceil(4 * Math.sqrt(tokens / peak)));
}

/**
 * Everything visible on the wide card, as it prints it, plus a style version:
 * the image is captured again exactly when it would look different.
 */
function wrappedOgVersion(summary: WrappedSummary): string {
  const peakDay = Math.max(0, ...summary.dailySeries.map((day) => day.totalTokens));
  const peakMonth = Math.max(1, ...summary.monthlyTokens);
  const fingerprint = ogFingerprint([
    String(WRAPPED_STYLE_VERSION),
    summary.login,
    String(summary.open),
    summary.persona.id,
    ...wrappedMetrics(summary).map((metric) => metric.value),
    ...summary.dailySeries.map((day) => `${day.date}:${activityLevel(day.totalTokens, peakDay)}`),
    ...summary.monthlyTokens.map((tokens) => String(Math.round((tokens / peakMonth) * 40))),
    formatTokens(peakMonth),
    ...summary.agents.slice(0, 4).map((agent) => `${agent.source}:${wholePercent(agent.sharePct)}`),
    ...wrappedTopModels(summary).models.map(
      ({ model, sharePct, tokens }) => `${model}:${tokens}:${sharePct.toFixed(1)}`,
    ),
  ]);

  return `wrapped-${summary.year}-${fingerprint}`;
}

function wrappedOgImageUrl(summary: WrappedSummary, origin = SITE_ORIGIN): string {
  const path = `/og/wrapped/${encodeURIComponent(summary.login)}/${summary.year}.png`;
  const url = new URL(path, origin);
  url.searchParams.set("v", wrappedOgVersion(summary));

  return url.toString();
}

export {
  activityLevel,
  buildWrappedSummary,
  featuredWrappedYear,
  FIRST_WRAPPED_YEAR,
  isWrappedOpen,
  isWrappedSeason,
  parseWrappedYear,
  wholePercent,
  WRAPPED_FORMATS,
  wrappedDescription,
  wrappedMetrics,
  wrappedOgImageUrl,
  wrappedOgVersion,
  wrappedPath,
  wrappedTitle,
  wrappedTopModels,
  wrappedUrl,
  yearBounds,
};

export type { WrappedFormat, WrappedMetric, WrappedSummary };
