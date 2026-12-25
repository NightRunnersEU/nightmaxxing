import type { Piece } from "ascii.rest";

import { DOT_GLYPHS, dotRadius } from "./scene-dots";
import type { SceneId } from "./scene-ids";
import { SCENES } from "./scenes";

/**
 * Draws ascii.rest scenes as dots on a canvas. The library's own `mount()` sets
 * them as text, cannot be paused or started part-way, and cannot draw into an
 * exported image; a scene itself is just a pure `frame(t)` function.
 */

interface SceneFrame {
  /** One palette index per cell, row by row. */
  color: Uint8Array;
  /** `rows` lines of `cols` glyphs. */
  text: string;
}

interface LoadedScene {
  cols: number;
  fps: number;
  frame: (t: number) => SceneFrame;
  ground: string;
  palette: readonly string[];
  rows: number;
}

interface SceneRect {
  height: number;
  width: number;
  x: number;
  y: number;
}

/** Device pixels per cell are capped: past this the dots gain nothing. */
const MAX_CELL_PIXELS = 8;

const loaded = new Map<SceneId, Promise<LoadedScene>>();

/**
 * A scene, ready to draw. Building one takes 30-270 ms of the main thread, so
 * it is done once per scene and callers wait for an idle moment.
 */
function loadScene(id: SceneId): Promise<LoadedScene> {
  const existing = loaded.get(id);
  if (existing !== undefined) {
    return existing;
  }
  const loading = SCENES[id].load().then(prepareScene);
  loaded.set(id, loading);
  // A failed chunk load may succeed later; don't remember the failure.
  loading.catch(() => loaded.delete(id));

  return loading;
}

function prepareScene(piece: Piece): LoadedScene {
  const { cols, fps, ground = "#000000", palette = [], rows } = piece.meta;
  const frame = piece.default();

  return {
    cols,
    fps,
    frame: (t) => {
      const color = new Uint8Array(cols * rows);
      return { color, text: frame(t, { color }) };
    },
    ground,
    palette,
    rows,
  };
}

/** Where a scene lands when it covers `box`: centred, cropped, aspect kept. */
function coverRect(scene: Pick<LoadedScene, "cols" | "rows">, box: SceneRect): SceneRect {
  const cell = Math.max(box.width / scene.cols, box.height / scene.rows);
  const width = cell * scene.cols;
  const height = cell * scene.rows;

  return {
    height,
    width,
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
  };
}

/** Draws one frame as vector dots covering `box`, cropped to it: for exported images. */
function drawSceneFrame(
  context: CanvasRenderingContext2D,
  scene: LoadedScene,
  t: number,
  box: SceneRect,
): void {
  const { color, text } = scene.frame(t);
  const at = coverRect(scene, box);
  const cell = at.width / scene.cols;
  const dots = new Map<number, [x: number, y: number, radius: number][]>();
  text.split("\n").forEach((line, row) => {
    for (let column = 0; column < line.length; column += 1) {
      const radius = dotRadius(line.charAt(column));
      if (radius === 0) {
        continue;
      }
      const index = color[row * scene.cols + column] ?? 0;
      const list = dots.get(index) ?? [];
      list.push([at.x + (column + 0.5) * cell, at.y + (row + 0.5) * cell, radius * cell]);
      dots.set(index, list);
    }
  });

  context.save();
  context.beginPath();
  context.rect(box.x, box.y, box.width, box.height);
  context.clip();
  context.fillStyle = scene.ground;
  context.fillRect(box.x, box.y, box.width, box.height);
  for (const [index, list] of dots) {
    context.fillStyle = scene.palette[index] ?? "#ffffff";
    context.beginPath();
    for (const [x, y, radius] of list) {
      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, Math.PI * 2);
    }
    context.fill();
  }
  context.restore();
}

/**
 * Paints frames onto `canvas`, redrawing only the cells that changed. Each
 * (dot, colour) pair is drawn once into an atlas and copied from there: a
 * scene has up to 20,000 cells.
 */
function createScenePainter(canvas: HTMLCanvasElement, scene: LoadedScene) {
  const context = canvas.getContext("2d");
  const cell = Math.min(
    MAX_CELL_PIXELS,
    Math.max(2, Math.round((canvas.clientWidth * (globalThis.devicePixelRatio || 1)) / scene.cols)),
  );
  canvas.width = cell * scene.cols;
  canvas.height = cell * scene.rows;
  const atlas = createDotAtlas(scene, cell);
  let last: SceneFrame | null = null;

  return (t: number): void => {
    if (context === null || atlas === null) {
      return;
    }
    const next = scene.frame(t);
    context.fillStyle = scene.ground;
    if (last === null) {
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    // Lines are `cols` glyphs plus a line break.
    for (let row = 0; row < scene.rows; row += 1) {
      for (let column = 0; column < scene.cols; column += 1) {
        const at = row * (scene.cols + 1) + column;
        const index = row * scene.cols + column;
        const glyph = next.text.charAt(at);
        const color = next.color[index] ?? 0;
        if (last !== null) {
          if (glyph === last.text.charAt(at) && color === last.color[index]) {
            continue;
          }
          context.fillRect(column * cell, row * cell, cell, cell);
        }
        if (dotRadius(glyph) > 0) {
          const dot = Math.max(0, DOT_GLYPHS.indexOf(glyph));
          context.drawImage(
            atlas,
            color * cell,
            dot * cell,
            cell,
            cell,
            column * cell,
            row * cell,
            cell,
            cell,
          );
        }
      }
    }
    last = next;
  };
}

/** Every dot size (rows) in every palette colour (columns). */
function createDotAtlas(scene: LoadedScene, cell: number): HTMLCanvasElement | null {
  const atlas = document.createElement("canvas");
  atlas.width = Math.max(1, scene.palette.length) * cell;
  atlas.height = DOT_GLYPHS.length * cell;
  const context = atlas.getContext("2d");
  if (context === null) {
    return null;
  }
  scene.palette.forEach((color, column) => {
    context.fillStyle = color;
    DOT_GLYPHS.forEach((glyph, row) => {
      context.beginPath();
      context.arc(
        (column + 0.5) * cell,
        (row + 0.5) * cell,
        dotRadius(glyph) * cell,
        0,
        Math.PI * 2,
      );
      context.fill();
    });
  });

  return atlas;
}

export { coverRect, createScenePainter, drawSceneFrame, loadScene, prepareScene };

export type { LoadedScene, SceneRect };
