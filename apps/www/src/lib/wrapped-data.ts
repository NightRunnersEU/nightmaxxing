import {
  ProfileDailyResponse,
  ProfileIdentityResponse,
  ProfileInsightsResponse,
} from "@nightmaxxing/api-contract";

import { runApi } from "./api";
import { fetchPublicProfile } from "./public-api";
import { buildWrappedSummary, yearBounds, type WrappedSummary } from "./wrapped";

/**
 * Loads a year of Wrapped and reduces it to the summary, so a page carries a
 * few kilobytes instead of every daily row.
 */

/** As the current viewer: a hidden profile still loads for its owner. Rejects when not found. */
async function loadWrapped(login: string, year: number, now = new Date()): Promise<WrappedSummary> {
  const range = yearBounds(year);
  // allSettled: every request is done before one failure answers for all.
  const [identity, daily, insights] = await Promise.allSettled([
    runApi((client) => client.profiles.identity({ params: { login } })),
    runApi((client) =>
      client.profiles.daily({
        params: { login },
        query: { groupBy: "sourceModel", includeRank: true, ...range },
      }),
    ),
    runApi((client) => client.insights.profile({ params: { login }, query: range })),
  ]);
  if (identity.status === "rejected") {
    throw identity.reason;
  }
  if (daily.status === "rejected") {
    throw daily.reason;
  }
  if (insights.status === "rejected") {
    throw insights.reason;
  }

  return buildWrappedSummary({
    daily: daily.value,
    identity: identity.value,
    insights: insights.value,
    now,
    year,
  });
}

/** Anonymously, for link previews. Null for an unknown or hidden profile. */
async function loadPublicWrapped(
  login: string,
  year: number,
  now = new Date(),
): Promise<WrappedSummary | null> {
  const range = yearBounds(year);
  const daily = new URLSearchParams({ groupBy: "sourceModel", includeRank: "true", ...range });
  const [identity, days, insights] = await Promise.all([
    fetchPublicProfile(login, "/identity", ProfileIdentityResponse),
    fetchPublicProfile(login, `/daily?${daily.toString()}`, ProfileDailyResponse),
    fetchPublicProfile(
      login,
      `/insights?${new URLSearchParams(range).toString()}`,
      ProfileInsightsResponse,
    ),
  ]);

  return identity === null || days === null || insights === null
    ? null
    : buildWrappedSummary({ daily: days, identity, insights, now, year });
}

export { loadPublicWrapped, loadWrapped };
