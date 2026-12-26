import { beforeAll, describe, expect, it } from "vite-plus/test";

import { FIXTURE_DAILY, wrappedFixture } from "../../../www/src/lib/wrapped-fixture";
import type { Canvas } from "./canvas";
import { cardLines, drawCard, MIN_CARD_COLS, MIN_CARD_ROWS, type CardOptions } from "./card";
import { loadTerminalScene, type TerminalScene } from "./scene";
import { SCENE_PIECES, type SceneId } from "./wrapped";

const LONG_LOGIN = "a".repeat(39);
const url = (login: string) => `https://maxxing.nrght.eu/${login}/wrapped/2026`;

let scene: TerminalScene;

beforeAll(async () => {
  scene = await loadTerminalScene("earthrise");
});

function rowsOf(canvas: Canvas): string[] {
  return Array.from({ length: canvas.rows }, (_, row) =>
    canvas.glyphs
      .slice(row * canvas.cols, (row + 1) * canvas.cols)
      .join("")
      .trimEnd(),
  );
}

function card(options: Partial<CardOptions> = {}) {
  const summary = options.summary ?? wrappedFixture();
  return drawCard({
    colors: "rgb",
    cols: 100,
    rows: 34,
    scene,
    seconds: 0,
    summary,
    urls: [url(summary.login)],
    ...options,
  });
}

describe("drawCard", () => {
  it("shows the website's figures under the scene", () => {
    const rows = rowsOf(card()).slice(17);

    expect(rows[0]).toContain("@alice · The Builder · so far");
    expect(rows.slice(1, 4)).toEqual([
      "",
      "  32.0M                   $24.00                  4                       3 days",
      "  Total tokens            API-equiv. spend        Active days             Longest streak",
    ]);
    expect(rows[5]).toMatch(/Top models by spend$/);
    expect(rows[6]).toMatch(/claude-sonnet-5-5 +66\.7%$/);
    expect(rows[12]).toMatch(/^ {2}J {3}F {3}M .* D +Claude Code 75% · OpenAI Codex 25%$/);
    expect(rows.slice(14)).toEqual([
      "  @alice is just getting started, with 4 active days.",
      "  https://maxxing.nrght.eu/alice/wrapped/2026",
    ]);
  });

  it("fits the smallest terminal, long names and links included", () => {
    const summary = wrappedFixture({ login: LONG_LOGIN });
    const canvas = card({ cols: MIN_CARD_COLS, rows: MIN_CARD_ROWS, summary });
    const rows = rowsOf(canvas);

    // One row is left for the player's key hint.
    expect(canvas.rows).toBe(MIN_CARD_ROWS - 1);
    expect(rows.at(-1)).toBe(`  ${url(LONG_LOGIN)}`);
    expect(rows.find((row) => row.includes("66.7%"))).toMatch(/ sonnet-5-5 +66\.7%$/);
  });

  it("shows the best link that fits, and never part of one", () => {
    const [long, short] = [`${url("alice")}?scene=${"x".repeat(60)}`, url("alice")];
    const lastRow = (urls: string[]) => rowsOf(card({ urls })).at(-1);

    expect(lastRow([long, short])).toBe(`  ${short}`);
    expect(lastRow([`${short}?scene=earthrise`, short])).toBe(`  ${short}?scene=earthrise`);
    expect(lastRow([long])).toBe("");
  });

  it("shortens the first agent rather than showing none", () => {
    const days = FIXTURE_DAILY.days.map((day) =>
      day.source === "claude" ? { ...day, source: "copilot" } : day,
    );
    const summary = wrappedFixture({ daily: { ...FIXTURE_DAILY, days } });
    const rows = rowsOf(card({ cols: MIN_CARD_COLS, rows: MIN_CARD_ROWS, summary }));

    expect(rows.at(-4)).toMatch(/D +GitHub Copilot… 75%$/);
  });

  it("stops the heatmap at the last synced day while the year runs", () => {
    const squares = (canvas: Canvas) => canvas.glyphs.filter((glyph) => glyph === "■").length;

    // August 11 is day 223.
    expect(squares(card())).toBe(223);
    expect(squares(card({ summary: wrappedFixture({ now: new Date("2027-03-01") }) }))).toBe(365);
    expect(squares(card({ progress: 0 }))).toBe(0);
  });

  it("shades one colour where the palette has no steps of it", () => {
    const glyphs = card({ colors: "256" }).glyphs;

    expect(glyphs.filter((glyph) => glyph === "█").length).toBeGreaterThan(0);
    expect(glyphs).not.toContain("■");
  });

  it.each(Object.keys(SCENE_PIECES) as SceneId[])("draws %s in its own colours", async (id) => {
    const drawn = await loadTerminalScene(id);
    const canvas = card({ scene: drawn });
    const dots = canvas.glyphs.slice(0, 600).filter((glyph) => "·•●".includes(glyph));

    expect(drawn.ground).toBe(Number.parseInt(SCENE_PIECES[id].ground.slice(1), 16));
    expect(dots.length).toBeGreaterThan(30);
    expect(new Set(canvas.ink.slice(0, 600)).size).toBeGreaterThan(3);
  });
});

describe("cardLines", () => {
  it("holds the same card as plain text", () => {
    expect(cardLines(wrappedFixture(), { cols: 40, unicode: true, url: url("alice") })).toEqual([
      "@alice - 2026 Wrapped so far",
      "The Builder: @alice is just getting started, with 4 active days.",
      "",
      "Total tokens      32.0M",
      "API-equiv. spend  $24.00",
      "Active days       4",
      "Longest streak    3 days",
      "",
      "Top models by spend",
      "  claude-sonnet-5-5   66.7%",
      "  gpt-5.3-codex       16.7%",
      "  claude-opus-5       16.7%",
      "",
      "Agents: Claude Code 75% · OpenAI Codex 25%",
      "",
      "https://maxxing.nrght.eu/alice/wrapped/2026",
    ]);
  });

  it("adds the heatmap where it fits, and stays ASCII where blocks can't be drawn", () => {
    const options = { cols: 80, url: url("alice") };
    const wide = cardLines(wrappedFixture(), { ...options, unicode: true });
    const ascii = cardLines(wrappedFixture(), { ...options, unicode: false });

    expect(wide.filter((line) => /[░▒▓█]/.test(line))).toHaveLength(4);
    expect(wide.find((line) => line.startsWith("J   F"))).toBeDefined();
    expect(ascii.join("\n")).toMatch(/^[\n -~]+$/);
  });

  it("counts tokens when nothing has a price", () => {
    const days = FIXTURE_DAILY.days.map((day) => ({ ...day, spendUsd: 0 }));
    const summary = wrappedFixture({ daily: { ...FIXTURE_DAILY, days } });
    const lines = cardLines(summary, { cols: 40, unicode: true, url: url("alice") });

    expect(lines).toContain("Top models by tokens");
    expect(lines.join("\n")).not.toContain("$");
  });
});
