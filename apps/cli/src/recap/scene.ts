import { mixRgb, parseRgb, type Canvas, type Rgb } from "./canvas";
import { SCENE_PIECES, type SceneId } from "./wrapped";

/**
 * Draws ascii.rest scenes with characters. A scene is a picture of 200 by 100
 * square cells holding one of three dots, too fine for most terminals, so each
 * character stands for a block of them: the dot says how much ink the block
 * has, its colour is the ink's, and the ground is the block's blurred tone,
 * which keeps shapes readable between the dots.
 */

interface TerminalScene {
  accent: Rgb;
  cols: number;
  frame: (seconds: number) => { color: Uint8Array; lines: string[] };
  ground: Rgb;
  palette: readonly Rgb[];
  rows: number;
}

/** How much of its cell each dot inks. */
const DOT_INK: Readonly<Record<string, number>> = { " ": 0, "·": 0.15, "•": 0.45, "●": 0.9 };
/** The share of a block's tone that shows behind its dot. */
const TONE = 0.62;
/** Where the crop sits when a scene is taller than its box: 0 is the top, 1 the bottom. */
const VERTICAL_FOCUS = 0.6;

const loaded = new Map<SceneId, Promise<TerminalScene>>();

/** A scene, ready to draw; building one takes up to a third of a second, so it happens once. */
function loadTerminalScene(id: SceneId): Promise<TerminalScene> {
  const existing = loaded.get(id);
  if (existing !== undefined) {
    return existing;
  }
  const { accent, ground, load } = SCENE_PIECES[id];
  const loading = load().then((piece): TerminalScene => {
    const { cols, palette = [], rows } = piece.meta;
    const draw = piece.default();
    return {
      accent: parseRgb(accent),
      cols,
      frame: (seconds) => {
        const color = new Uint8Array(cols * rows);
        return { color, lines: draw(seconds, { color }).split("\n") };
      },
      ground: parseRgb(ground),
      palette: palette.map(parseRgb),
      rows,
    };
  });
  loaded.set(id, loading);

  return loading;
}

function blockGlyph(ink: number): string {
  if (ink < 0.04) {
    return " ";
  }

  return ink < 0.2 ? "·" : ink < 0.48 ? "•" : "●";
}

/** Covers the canvas' first `height` rows with the scene as it is at `seconds`. */
function drawScene(canvas: Canvas, scene: TerminalScene, seconds: number, height: number): void {
  const { color, lines } = scene.frame(seconds);
  // A character is twice as tall as it is wide.
  const step = Math.min(scene.cols / canvas.cols, scene.rows / (2 * height));
  const left = (scene.cols - step * canvas.cols) / 2;
  const top = (scene.rows - step * 2 * height) * VERTICAL_FOCUS;
  const [groundRed, groundGreen, groundBlue] = [
    (scene.ground >> 16) & 255,
    (scene.ground >> 8) & 255,
    scene.ground & 255,
  ];

  for (let row = 0; row < height; row += 1) {
    const fromRow = Math.floor(top + row * 2 * step);
    const toRow = Math.max(fromRow + 1, Math.floor(top + (row + 1) * 2 * step));
    for (let column = 0; column < canvas.cols; column += 1) {
      const fromColumn = Math.floor(left + column * step);
      const toColumn = Math.max(fromColumn + 1, Math.floor(left + (column + 1) * step));
      let [ink, red, green, blue] = [0, 0, 0, 0];
      for (let y = fromRow; y < toRow; y += 1) {
        for (let x = fromColumn; x < toColumn; x += 1) {
          const weight = DOT_INK[lines[y]?.[x] ?? " "] ?? 0.45;
          const dot = scene.palette[color[y * scene.cols + x] ?? 0] ?? 0xffffff;
          ink += weight;
          red += ((dot >> 16) & 255) * weight;
          green += ((dot >> 8) & 255) * weight;
          blue += (dot & 255) * weight;
        }
      }
      const blocks = (toRow - fromRow) * (toColumn - fromColumn);
      const cell = row * canvas.cols + column;
      const share = ink / blocks;
      const inkColor =
        ink === 0
          ? scene.ground
          : (Math.round(red / ink) << 16) | (Math.round(green / ink) << 8) | Math.round(blue / ink);
      const tone =
        (Math.round(groundRed + red / blocks - groundRed * share) << 16) |
        (Math.round(groundGreen + green / blocks - groundGreen * share) << 8) |
        Math.round(groundBlue + blue / blocks - groundBlue * share);
      canvas.glyphs[cell] = blockGlyph(share);
      canvas.ink[cell] = mixRgb(inkColor, 0xffffff, 0.06);
      canvas.ground[cell] = mixRgb(scene.ground, tone, TONE);
    }
  }
}

export { drawScene, loadTerminalScene };

export type { TerminalScene };
