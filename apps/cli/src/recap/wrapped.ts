/**
 * The one place where the CLI uses the website's code: Wrapped's figures,
 * persona, wording and scenes, so `nightmaxxing recap` and
 * `/<login>/wrapped/<year>` cannot disagree. The files stay in apps/www, where
 * upstream's are merged; import them through here only, and keep what they
 * import free of React and the DOM (the CLI's type check fails otherwise).
 *
 * A released CLI bundles its own copy, so a change to personas or wording
 * reaches the terminal with the next CLI release.
 */

import type { SceneId } from "../../../www/src/components/wrapped/scene-ids";
import { neighborScene, SCENE_PIECES } from "../../../www/src/components/wrapped/scene-pieces";
import { enumerateDays, weekdayMondayFirst } from "../../../www/src/lib/dates";
import { formatTokens, formatUsd } from "../../../www/src/lib/format";
import {
  activityLevel,
  buildWrappedSummary,
  featuredWrappedYear,
  FIRST_WRAPPED_YEAR,
  parseWrappedYear,
  wholePercent,
  wrappedMetrics,
  wrappedTopModels,
  wrappedUrl,
  yearBounds,
  type WrappedSummary,
} from "../../../www/src/lib/wrapped";

export {
  activityLevel,
  buildWrappedSummary,
  enumerateDays,
  featuredWrappedYear,
  FIRST_WRAPPED_YEAR,
  formatTokens,
  formatUsd,
  neighborScene,
  parseWrappedYear,
  SCENE_PIECES,
  weekdayMondayFirst,
  wholePercent,
  wrappedMetrics,
  wrappedTopModels,
  wrappedUrl,
  yearBounds,
};

export type { SceneId, WrappedSummary };
