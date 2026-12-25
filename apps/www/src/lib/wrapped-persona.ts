import type { SceneId } from "../components/wrapped/scene-ids";
import { modelColorKey } from "../components/charts/model-colors";
import { weekdayMondayFirst } from "./dates";
import type { RecapSummary } from "./recap";

/**
 * The year's "persona": the one trait that stands out most. Every trait is
 * scored as how far it goes past its own threshold (0 at the threshold, 1 at
 * its maximum), so an unusual streak beats a slightly high weekend share.
 */

type PersonaId =
  | "builder"
  | "hopper"
  | "loyalist"
  | "marathoner"
  | "nineToFiver"
  | "orchestrator"
  | "sprinter"
  | "weekender";

interface Persona {
  /** What earned it, in one sentence, as "@login …" continues. */
  detail: string;
  id: PersonaId;
  name: string;
  /** The scene Wrapped opens with. */
  scene: SceneId;
}

interface PersonaTrait {
  /** One sentence after the login: "@alex " + detail. */
  detail: string;
  id: Exclude<PersonaId, "builder">;
  /** Scores 1. Set out of reach for traits whose extreme is common, like a single model. */
  max: number;
  threshold: number;
  /** Null when there is too little data to judge the trait. */
  value: number | null;
}

/** Below this many active days nothing stands out reliably. */
const MIN_ACTIVE_DAYS = 10;

const PERSONAS: Readonly<Record<PersonaId, { name: string; scene: SceneId }>> = {
  builder: { name: "The Builder", scene: "aurora-fjord" },
  hopper: { name: "The Model Hopper", scene: "tokyo-rain" },
  loyalist: { name: "The Loyalist", scene: "night-coast" },
  marathoner: { name: "The Marathoner", scene: "desert-night" },
  nineToFiver: { name: "The Nine-to-Fiver", scene: "marine-drive" },
  orchestrator: { name: "The Orchestrator", scene: "lantern-lake" },
  sprinter: { name: "The Sprinter", scene: "storm-plains" },
  weekender: { name: "The Weekend Warrior", scene: "ocean-sunset" },
};

/** Model-name openings that belong to a vendor whose name they don't start with. */
const VENDOR_PREFIXES: readonly (readonly [prefix: string, vendor: string])[] = [
  ["claude", "anthropic"],
  ["gpt", "openai"],
  ["codex", "openai"],
  ["o1", "openai"],
  ["o3", "openai"],
  ["o4", "openai"],
  ["gemini", "google"],
  ["gemma", "google"],
  ["grok", "xai"],
  ["kimi", "moonshot"],
  ["glm", "zai"],
  ["devstral", "mistral"],
  ["codestral", "mistral"],
  ["qwen", "alibaba"],
  ["qwq", "alibaba"],
];

/** Who makes a model, so upgrading Claude to a newer Claude is not "hopping". */
function modelVendor(model: string): string {
  const key = modelColorKey(model);
  const known = VENDOR_PREFIXES.find(([prefix]) => key.startsWith(prefix));

  if (known !== undefined) {
    return known[1];
  }
  // "llama3.1-70b" and "llama4-scout" are the same lab: the letters before the generation.
  return /^[a-z]+/i.exec(key)?.[0] ?? key;
}

/** The share (0-1) of tokens used on Saturdays and Sundays; null without tokens. */
function weekendShare(summary: RecapSummary): number | null {
  const weekend = summary.dailySeries
    .filter((day) => weekdayMondayFirst(day.date) >= 5)
    .reduce((sum, day) => sum + day.totalTokens, 0);

  return summary.totalTokens === 0 ? null : weekend / summary.totalTokens;
}

/** Times the month's leading model moved to another vendor. */
function vendorChanges(summary: RecapSummary): number {
  const vendors = summary.modelRuns.map((run) => modelVendor(run.model));

  return vendors.filter((vendor, index) => index > 0 && vendor !== vendors[index - 1]).length;
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function personaTraits(summary: RecapSummary): PersonaTrait[] {
  const { activeDays, longestStreakDays, multiAgentDays, topSpendDays, totalSpendUsd } = summary;
  const activeMonths = summary.monthlyTokens.filter((tokens) => tokens > 0).length;
  const weekend = weekendShare(summary);
  const changes = vendorChanges(summary);
  const lead = summary.modelsByTokens[0];
  const leadShare = (lead?.sharePct ?? 0) / 100;
  const topDays =
    totalSpendUsd > 0
      ? topSpendDays.slice(0, 3).reduce((sum, day) => sum + day.totalUsd, 0) / totalSpendUsd
      : null;

  // On an exact tie the earlier trait wins.
  return [
    {
      detail: `kept going for ${longestStreakDays} days in a row.`,
      id: "marathoner",
      max: 90,
      threshold: 21,
      value: longestStreakDays,
    },
    {
      detail: `did ${percent(weekend ?? 0)} of the year’s tokens on weekends.`,
      id: "weekender",
      max: 1,
      threshold: 0.4,
      value: weekend,
    },
    {
      detail: `switched to another lab’s model ${changes} times to stay on top.`,
      id: "hopper",
      max: 1,
      threshold: 0.4,
      value: changes >= 3 ? changes / Math.max(1, activeMonths - 1) : null,
    },
    {
      detail: `ran more than one coding agent on ${multiAgentDays} days.`,
      id: "orchestrator",
      max: 1,
      threshold: 0.2,
      value: multiAgentDays / Math.max(1, activeDays),
    },
    {
      detail: `burned ${percent(topDays ?? 0)} of the year’s spend in just three days.`,
      id: "sprinter",
      max: 1,
      threshold: 0.4,
      value: activeDays >= 14 ? topDays : null,
    },
    {
      detail: `stuck with ${lead?.model ?? "one model"} for ${percent(leadShare)} of all tokens.`,
      id: "loyalist",
      max: 1.25,
      threshold: 0.8,
      value: activeMonths >= 3 ? leadShare : null,
    },
    {
      detail: "kept coding agents to weekdays, almost without exception.",
      id: "nineToFiver",
      max: 1.1,
      threshold: 0.9,
      value: activeDays >= 30 && weekend !== null ? 1 - weekend : null,
    },
  ];
}

/**
 * The most distinctive trait of a year; "The Builder" when none stands out.
 * `open` is whether the year is still running, which decides the tense.
 */
function wrappedPersona(summary: RecapSummary, open: boolean): Persona {
  let best: { score: number; trait: PersonaTrait } | null = null;
  for (const trait of summary.activeDays < MIN_ACTIVE_DAYS ? [] : personaTraits(summary)) {
    if (trait.value === null || trait.value < trait.threshold) {
      continue;
    }
    const score = Math.min(1, (trait.value - trait.threshold) / (trait.max - trait.threshold));
    if (best === null || score > best.score) {
      best = { score, trait };
    }
  }
  if (best === null) {
    const { activeDays } = summary;
    const days = `${activeDays} active ${activeDays === 1 ? "day" : "days"}`;
    return {
      ...PERSONAS.builder,
      detail:
        activeDays < MIN_ACTIVE_DAYS
          ? `${open ? "is just getting started" : "got started"}, with ${days}.`
          : "mixed it up, with no single habit standing out.",
      id: "builder",
    };
  }
  const { detail, id } = best.trait;

  return { ...PERSONAS[id], detail, id };
}

export { modelVendor, PERSONAS, wrappedPersona };

export type { Persona, PersonaId };
