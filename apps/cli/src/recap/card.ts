import {
  createCanvas,
  mixRgb,
  plainText,
  putText,
  tint,
  truncate,
  type Canvas,
  type ColorMode,
  type Rgb,
} from "./canvas";
import { drawScene, type TerminalScene } from "./scene";
import { LARGE_FONT, putTitle, SMALL_FONT, titleWidth } from "./title";
import {
  activityLevel,
  enumerateDays,
  weekdayMondayFirst,
  wholePercent,
  wrappedMetrics,
  wrappedTopModels,
  type WrappedSummary,
} from "./wrapped";

/**
 * The year on one terminal card, like the website's: a scene with the title,
 * the four figures, the year as a heatmap, the top models, the persona and the
 * link. `cardLines` is the same card as plain lines, for terminals and pipes
 * that can't show the drawn one.
 */

interface CardOptions {
  colors: ColorMode;
  cols: number;
  /** 0-1: how far the heatmap and the bars have filled in. */
  progress?: number;
  /** The terminal's height; the scene takes what the rest leaves. */
  rows: number;
  scene: TerminalScene;
  seconds: number;
  summary: WrappedSummary;
  /** Links to the year on the website, best first; the card shows the first that fits. */
  urls: readonly string[];
}

/** The smallest terminal the drawn card fits. */
const MIN_CARD_COLS = 80;
const MIN_CARD_ROWS = 24;
/** Past this the card only gets emptier. */
const MAX_CARD_COLS = 100;
const SCENE_ROWS = { max: 18, min: 8 } as const;
/** Rows below the scene: figures, heatmap with its months, persona and link, and the gaps. */
const DATA_ROWS = 15;
/** The title takes two large lines from this scene height, else one small line. */
const LARGE_TITLE_ROWS = 13;

const MARGIN = 2;
const MODELS_LEFT = 59;
const CARD_GROUND: Rgb = 0x0e0e12;
const FOREGROUND: Rgb = 0xf5f5f7;
const MUTED: Rgb = 0x8f929d;
const TRACK: Rgb = 0x34363e;
const MONTH_INITIALS = "JFMAMJJASOND";
/** Heatmap levels without colour, quietest first. */
const LEVEL_SHADES = ["·", "░", "▒", "▓", "█"] as const;

interface HeatmapDay {
  date: string;
  level: number;
  week: number;
  weekday: number;
}

/** The year's days up to the last synced one, as the website's heatmap places them. */
function heatmapDays({ dailySeries, open, year }: WrappedSummary): HeatmapDay[] {
  const start = `${year}-01-01`;
  const last = open ? (dailySeries.at(-1)?.date ?? start) : `${year}-12-31`;
  const byDate = new Map(dailySeries.map((day) => [day.date, day.totalTokens]));
  const peak = Math.max(0, ...byDate.values());
  const offset = weekdayMondayFirst(start);

  return enumerateDays(start, last).map((date, index) => ({
    date,
    level: activityLevel(byDate.get(date) ?? 0, peak),
    week: Math.floor((index + offset) / 7),
    weekday: (index + offset) % 7,
  }));
}

/** The week each month's first day falls in. */
function monthWeeks(year: number): number[] {
  const offset = weekdayMondayFirst(`${year}-01-01`);

  return enumerateDays(`${year}-01-01`, `${year}-12-31`).flatMap((date, index) =>
    date.endsWith("-01") ? [Math.floor((index + offset) / 7)] : [],
  );
}

/** The first link the card has room for, or null: a shortened link opens nothing. */
function fittingUrl(urls: readonly string[], cols: number): string | null {
  return urls.find((url) => url.length <= Math.min(MAX_CARD_COLS, cols) - MARGIN) ?? null;
}

function personaSentence({ login, persona }: WrappedSummary): string {
  return `@${login} ${plainText(persona.detail.replaceAll("’", "'"))}`;
}

function drawCard(options: CardOptions): Canvas {
  const { progress = 1, scene, seconds, summary, urls } = options;
  const cols = Math.min(MAX_CARD_COLS, options.cols);
  const sceneRows = Math.min(
    SCENE_ROWS.max,
    Math.max(SCENE_ROWS.min, options.rows - DATA_ROWS - 1),
  );
  const canvas = createCanvas(cols, sceneRows + DATA_ROWS, CARD_GROUND);

  drawScene(canvas, scene, seconds, sceneRows);
  drawTitle(canvas, summary, scene, sceneRows);

  const metrics = wrappedMetrics(summary);
  const column = Math.floor((cols - MARGIN) / metrics.length);
  metrics.forEach(({ label, value }, index) => {
    putText(canvas, MARGIN + index * column, sceneRows + 1, value, FOREGROUND, { bold: true });
    putText(canvas, MARGIN + index * column, sceneRows + 2, label, MUTED);
  });

  const dataTop = sceneRows + 4;
  drawHeatmap(canvas, summary, dataTop, scene.accent, progress, options.colors);
  drawModels(canvas, summary, dataTop, scene.accent, progress);

  const width = cols - 2 * MARGIN;
  putText(canvas, MARGIN, dataTop + 9, truncate(personaSentence(summary), width), FOREGROUND);
  putText(canvas, MARGIN, dataTop + 10, fittingUrl(urls, options.cols) ?? "", scene.accent);

  return canvas;
}

function drawTitle(
  canvas: Canvas,
  { login, open, persona, year }: WrappedSummary,
  { accent }: TerminalScene,
  sceneRows: number,
): void {
  const large = sceneRows >= LARGE_TITLE_ROWS;
  const font = large ? LARGE_FONT : SMALL_FONT;
  const yearWidth = titleWidth(String(year), font);
  const wordWidth = titleWidth("WRAPPED", font);
  const top = sceneRows - (large ? 11 : 5);

  tint(
    canvas,
    {
      height: sceneRows - top + 1,
      width: MARGIN + (large ? wordWidth : yearWidth + 3 + wordWidth) + 3,
      x: 0,
      y: top - 1,
    },
    0x000000,
    0.55,
  );
  putTitle(canvas, MARGIN, top, String(year), FOREGROUND, font);
  if (large) {
    putTitle(canvas, MARGIN, top + 5, "WRAPPED", accent, font);
  } else {
    putTitle(canvas, MARGIN + yearWidth + 3, top, "WRAPPED", accent, font);
  }
  putText(
    canvas,
    MARGIN,
    sceneRows - 1,
    `@${login} · ${persona.name}${open ? " · so far" : ""}`,
    FOREGROUND,
    { bold: true },
  );
}

function drawHeatmap(
  canvas: Canvas,
  summary: WrappedSummary,
  top: number,
  accent: Rgb,
  progress: number,
  colors: ColorMode,
): void {
  const days = heatmapDays(summary);
  for (const { level, week, weekday } of days.slice(0, Math.ceil(days.length * progress))) {
    if (colors === "rgb") {
      const ink = level === 0 ? TRACK : mixRgb(TRACK, accent, 0.25 + 0.1875 * level);
      putText(canvas, MARGIN + week, top + weekday, "■", ink);
    } else {
      // The palette has no even steps of one colour, so the glyph carries the level.
      const shade = LEVEL_SHADES[level] ?? " ";
      putText(canvas, MARGIN + week, top + weekday, shade, level === 0 ? MUTED : accent);
    }
  }
  monthWeeks(summary.year).forEach((week, month) => {
    putText(canvas, MARGIN + week, top + 7, MONTH_INITIALS[month] ?? "", MUTED);
  });
}

function drawModels(
  canvas: Canvas,
  summary: WrappedSummary,
  top: number,
  accent: Rgb,
  progress: number,
): void {
  const width = canvas.cols - MODELS_LEFT - MARGIN;
  const { bySpend, models } = wrappedTopModels(summary);
  putText(canvas, MODELS_LEFT, top, `Top models by ${bySpend ? "spend" : "tokens"}`, MUTED);
  models.forEach(({ model, sharePct }, index) => {
    const share = `${sharePct.toFixed(1)}%`;
    const y = top + 1 + index * 2;
    putText(canvas, MODELS_LEFT, y, modelLabel(model, width - share.length - 1), FOREGROUND);
    putText(canvas, MODELS_LEFT + width - share.length, y, share, MUTED);
    putText(canvas, MODELS_LEFT, y + 1, "━".repeat(width), TRACK);
    const filled = Math.round((width * sharePct * progress) / 100);
    putText(canvas, MODELS_LEFT, y + 1, "━".repeat(Math.min(width, Math.max(1, filled))), accent);
  });
  putText(canvas, MODELS_LEFT, top + 7, agentLine(summary, width), MUTED);
}

/** A model name in `width` cells: "claude-" goes first, as cutting the end hides the version. */
function modelLabel(model: string, width: number): string {
  const name = plainText(model);

  return truncate(name.length > width ? name.replace(/^claude-/, "") : name, width);
}

/** Agents by share of tokens, as many of the first four as fit; the first one always does. */
function agentLine({ agents }: WrappedSummary, width: number): string {
  let line = "";
  for (const agent of agents.slice(0, 4)) {
    const label = plainText(agent.label);
    const share = wholePercent(agent.sharePct);
    if (line === "") {
      line = `${truncate(label, width - share.length - 1)} ${share}`;
      continue;
    }
    const next = `${line} · ${label} ${share}`;
    if (next.length > width) {
      break;
    }
    line = next;
  }

  return line;
}

/** The card as plain lines; the heatmap only where its shades can be shown. */
function cardLines(
  summary: WrappedSummary,
  { cols, unicode, url }: { cols: number; unicode: boolean; url: string },
): string[] {
  const { login, open, persona, year } = summary;
  const metrics = wrappedMetrics(summary);
  const { bySpend, models } = wrappedTopModels(summary);
  const rows = models.map(({ model, sharePct }) => ({
    name: plainText(model),
    share: `${sharePct.toFixed(1)}%`,
  }));
  const labelWidth = Math.max(...metrics.map(({ label }) => label.length));
  const nameWidth = Math.max(0, ...rows.map(({ name }) => name.length));
  const weeks = Math.max(...monthWeeks(year)) + 5;
  const agents = agentLine(summary, Number.POSITIVE_INFINITY);

  return [
    `@${login} - ${year} Wrapped${open ? " so far" : ""}`,
    `${persona.name}: ${personaSentence(summary)}`,
    "",
    ...metrics.map(({ label, value }) => `${label.padEnd(labelWidth)}  ${value}`),
    "",
    ...(unicode && cols > weeks ? [...heatmapLines(summary), ""] : []),
    `Top models by ${bySpend ? "spend" : "tokens"}`,
    ...rows.map(({ name, share }) => `  ${name.padEnd(nameWidth)}  ${share.padStart(6)}`),
    ...(agents === "" ? [] : ["", `Agents: ${unicode ? agents : agents.replaceAll(" · ", ", ")}`]),
    "",
    url,
  ];
}

function heatmapLines(summary: WrappedSummary): string[] {
  const grid = Array.from({ length: 7 }, () => Array<string>(54).fill(" "));
  for (const { level, week, weekday } of heatmapDays(summary)) {
    const row = grid[weekday];
    if (row !== undefined) {
      row[week] = LEVEL_SHADES[level] ?? " ";
    }
  }
  const months = Array<string>(54).fill(" ");
  monthWeeks(summary.year).forEach((week, month) => {
    months[week] = MONTH_INITIALS[month] ?? " ";
  });

  return [...grid, months].map((row) => row.join("").trimEnd());
}

export {
  CARD_GROUND,
  cardLines,
  drawCard,
  fittingUrl,
  FOREGROUND,
  MAX_CARD_COLS,
  MIN_CARD_COLS,
  MIN_CARD_ROWS,
  MUTED,
};

export type { CardOptions };
