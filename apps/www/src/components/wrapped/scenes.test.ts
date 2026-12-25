import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { DOT_GLYPHS } from "./scene-dots";
import { SCENE_IDS } from "./scene-ids";
import { coverRect, prepareScene } from "./scene-player";
import { neighborScene, SCENES } from "./scenes";

const STILLS_DIR = join(import.meta.dirname, "../../assets/scenes");

describe("Wrapped scenes", () => {
  it("has one committed still per scene, on the scene's own ground", () => {
    expect(readdirSync(STILLS_DIR).sort()).toEqual(SCENE_IDS.map((id) => `${id}.svg`).sort());
    for (const id of SCENE_IDS) {
      const still = readFileSync(join(STILLS_DIR, `${id}.svg`), "utf8");
      expect(still).toContain(`<path fill="${SCENES[id].ground}"`);
    }
  });

  it("matches the pieces ascii.rest ships: grid, ground, colours and dots", async () => {
    const piece = await SCENES["earthrise"].load();
    const scene = prepareScene(piece);
    const { color, text } = scene.frame(0);
    const lines = text.split("\n");

    expect(scene.ground).toBe(SCENES["earthrise"].ground);
    expect(lines).toHaveLength(scene.rows);
    expect(lines.every((line) => line.length === scene.cols)).toBe(true);
    expect(new Set(text.replaceAll("\n", ""))).toEqual(new Set([" ", ...DOT_GLYPHS]));
    expect(color).toHaveLength(scene.cols * scene.rows);
    expect(Math.max(...color)).toBeLessThan(scene.palette.length);
  });

  it("steps through the carousel and wraps around", () => {
    const [first, second] = SCENE_IDS;
    const last = SCENE_IDS.at(-1);

    expect(neighborScene(first, 1)).toBe(second);
    expect(neighborScene(first, -1)).toBe(last);
    expect(neighborScene(last ?? first, 1)).toBe(first);
  });

  it("covers a box without distorting the scene", () => {
    const grid = { cols: 200, rows: 100 };

    // A tall box crops the sides, a wide one the top and bottom.
    expect(coverRect(grid, { height: 400, width: 400, x: 0, y: 0 })).toEqual({
      height: 400,
      width: 800,
      x: -200,
      y: 0,
    });
    expect(coverRect(grid, { height: 100, width: 400, x: 10, y: 20 })).toEqual({
      height: 200,
      width: 400,
      x: 10,
      y: -30,
    });
  });
});
