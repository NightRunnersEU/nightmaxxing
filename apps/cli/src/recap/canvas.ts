/**
 * A grid of coloured character cells, and the escape codes that print it:
 * whole, for the card left in the scrollback, or only what changed, for the
 * animation. Every cell has its own ground, so the card reads the same on a
 * light terminal as on a dark one.
 */

/** A colour as 0xrrggbb. */
type Rgb = number;

/** `rgb` is 24-bit colour; `256` the xterm palette, for terminals without it. */
type ColorMode = "256" | "rgb";

interface Canvas {
  readonly bold: Uint8Array;
  readonly cols: number;
  readonly glyphs: string[];
  readonly ground: Int32Array;
  readonly ink: Int32Array;
  readonly rows: number;
}

const RESET = "\x1b[0m";
/** Unchanged cells that a run of changed ones is carried over, rather than moving the cursor. */
const RUN_GAP = 4;
/** How far a colour may drift on each channel before its cell is sent again. */
const COLOR_TOLERANCE = 6;
/** The channel values of the xterm palette's 6x6x6 colour cube. */
const CUBE: readonly number[] = [0, 95, 135, 175, 215, 255];

function createCanvas(cols: number, rows: number, ground: Rgb): Canvas {
  const cells = cols * rows;

  return {
    bold: new Uint8Array(cells),
    cols,
    glyphs: Array<string>(cells).fill(" "),
    ground: new Int32Array(cells).fill(ground),
    ink: new Int32Array(cells).fill(ground),
    rows,
  };
}

function parseRgb(hex: string): Rgb {
  return Number.parseInt(hex.slice(1, 7), 16);
}

function channels(color: Rgb): [red: number, green: number, blue: number] {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

function packRgb(red: number, green: number, blue: number): Rgb {
  return (Math.round(red) << 16) | (Math.round(green) << 8) | Math.round(blue);
}

/** `from` moved towards `to` by `amount` (0-1). */
function mixRgb(from: Rgb, to: Rgb, amount: number): Rgb {
  const [r, g, b] = channels(from);
  const [r2, g2, b2] = channels(to);

  return packRgb(r + (r2 - r) * amount, g + (g2 - g) * amount, b + (b2 - b) * amount);
}

/** Writes `text` over the cells' own ground; what falls outside the canvas is dropped. */
function putText(
  canvas: Canvas,
  x: number,
  y: number,
  text: string,
  ink: Rgb,
  options: { bold?: boolean } = {},
): void {
  if (y < 0 || y >= canvas.rows) {
    return;
  }
  let column = x;
  for (const glyph of text) {
    if (column >= 0 && column < canvas.cols) {
      const cell = y * canvas.cols + column;
      canvas.glyphs[cell] = glyph;
      canvas.ink[cell] = ink;
      canvas.bold[cell] = options.bold === true ? 1 : 0;
    }
    column += 1;
  }
}

/** Mixes a rectangle towards `color`, glyphs and ground alike. */
function tint(
  canvas: Canvas,
  box: { height: number; width: number; x: number; y: number },
  color: Rgb,
  amount: number,
): void {
  for (let y = Math.max(0, box.y); y < Math.min(canvas.rows, box.y + box.height); y += 1) {
    for (let x = Math.max(0, box.x); x < Math.min(canvas.cols, box.x + box.width); x += 1) {
      const cell = y * canvas.cols + x;
      canvas.ink[cell] = mixRgb(canvas.ink[cell] ?? 0, color, amount);
      canvas.ground[cell] = mixRgb(canvas.ground[cell] ?? 0, color, amount);
    }
  }
}

/**
 * Text from outside (model and agent names) as characters that are safe to
 * print and one cell wide: control characters could move the cursor, and wide
 * ones would push the row out of line.
 */
function plainText(value: string): string {
  return Array.from(value, (character) => {
    const code = character.codePointAt(0) ?? 0;
    return (code >= 0x20 && code < 0x7f) || (code >= 0xa1 && code < 0x300) ? character : "?";
  }).join("");
}

function truncate(value: string, width: number): string {
  const characters = Array.from(value);

  return characters.length <= width
    ? value
    : `${characters.slice(0, Math.max(0, width - 1)).join("")}…`;
}

function colorCode(layer: 38 | 48, color: Rgb, mode: ColorMode): string {
  return mode === "rgb"
    ? `${layer};2;${channels(color).join(";")}`
    : `${layer};5;${paletteIndex(color)}`;
}

/** The nearest xterm colour: from the 6x6x6 cube, or the grey ramp when that is closer. */
function paletteIndex(color: Rgb): number {
  const [red, green, blue] = channels(color);
  const [r, g, b] = [nearestCubeStep(red), nearestCubeStep(green), nearestCubeStep(blue)];
  // 24 greys, from 8 to 238 in steps of 10.
  const grey = Math.min(23, Math.max(0, Math.round(((red + green + blue) / 3 - 8) / 10)));
  const distance = (x: number, y: number, z: number) =>
    (x - red) ** 2 + (y - green) ** 2 + (z - blue) ** 2;
  const greyLevel = 8 + grey * 10;

  return distance(greyLevel, greyLevel, greyLevel) <
    distance(CUBE[r] ?? 0, CUBE[g] ?? 0, CUBE[b] ?? 0)
    ? 232 + grey
    : 16 + 36 * r + 6 * g + b;
}

function nearestCubeStep(value: number): number {
  let nearest = 0;
  CUBE.forEach((level, step) => {
    if (Math.abs(level - value) < Math.abs((CUBE[nearest] ?? 0) - value)) {
      nearest = step;
    }
  });

  return nearest;
}

/** Cells `start` to `end` of one row, as text with colours; ends in the terminal's own. */
function renderCells(canvas: Canvas, start: number, end: number, mode: ColorMode): string {
  let output = "";
  let style = "";
  for (let cell = start; cell < end; cell += 1) {
    const glyph = canvas.glyphs[cell] ?? " ";
    // A space shows no ink, so it can keep the run's.
    const next = [
      canvas.bold[cell] === 1 ? "0;1" : "0",
      ...(glyph === " " ? [] : [colorCode(38, canvas.ink[cell] ?? 0, mode)]),
      colorCode(48, canvas.ground[cell] ?? 0, mode),
    ].join(";");
    if (next !== style) {
      output += `\x1b[${next}m`;
      style = next;
    }
    output += glyph;
  }

  return `${output}${RESET}`;
}

/** The whole canvas, one string per row. */
function renderRows(canvas: Canvas, mode: ColorMode): string[] {
  return Array.from({ length: canvas.rows }, (_, row) =>
    renderCells(canvas, row * canvas.cols, (row + 1) * canvas.cols, mode),
  );
}

function sameColor(a: Rgb, b: Rgb): boolean {
  if (a === b) {
    return true;
  }
  const other = channels(b);

  return channels(a).every(
    (value, index) => Math.abs(value - (other[index] ?? 0)) <= COLOR_TOLERANCE,
  );
}

/**
 * What turns the screen from `shown` into `next`, `left` columns in, and what
 * is on screen afterwards. A scene moves a few cells in a hundred per frame,
 * so sending whole rows would be many times the bytes. Cells whose colour only
 * drifted keep their old value in the result, so slow drifts still arrive.
 */
function renderChanges(
  shown: Canvas | null,
  next: Canvas,
  mode: ColorMode,
  left = 0,
): { output: string; shown: Canvas } {
  if (shown === null || shown.cols !== next.cols || shown.rows !== next.rows) {
    const output = renderRows(next, mode)
      .map((row, index) => `\x1b[${index + 1};${left + 1}H${row}`)
      .join("");
    return { output, shown: next };
  }

  const changed = (cell: number) =>
    shown.glyphs[cell] !== next.glyphs[cell] ||
    shown.bold[cell] !== next.bold[cell] ||
    !sameColor(shown.ground[cell] ?? 0, next.ground[cell] ?? 0) ||
    (next.glyphs[cell] !== " " && !sameColor(shown.ink[cell] ?? 0, next.ink[cell] ?? 0));
  let output = "";
  for (let row = 0; row < next.rows; row += 1) {
    const rowEnd = (row + 1) * next.cols;
    let cell = row * next.cols;
    while (cell < rowEnd) {
      if (!changed(cell)) {
        cell += 1;
        continue;
      }
      let end = cell + 1;
      for (let ahead = end; ahead < rowEnd && ahead - end < RUN_GAP; ahead += 1) {
        if (changed(ahead)) {
          end = ahead + 1;
        }
      }
      output += `\x1b[${row + 1};${left + (cell % next.cols) + 1}H${renderCells(next, cell, end, mode)}`;
      for (let sent = cell; sent < end; sent += 1) {
        shown.glyphs[sent] = next.glyphs[sent] ?? " ";
        shown.bold[sent] = next.bold[sent] ?? 0;
        shown.ground[sent] = next.ground[sent] ?? 0;
        shown.ink[sent] = next.ink[sent] ?? 0;
      }
      cell = end;
    }
  }

  return { output, shown };
}

export {
  createCanvas,
  mixRgb,
  parseRgb,
  plainText,
  putText,
  renderChanges,
  renderRows,
  tint,
  truncate,
};

export type { Canvas, ColorMode, Rgb };
