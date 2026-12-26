import { putText, type Canvas, type Rgb } from "./canvas";

/**
 * Block letters for the card's title, two pixels to a character cell. Only the
 * characters "<year> WRAPPED" needs, taken from ascii.rest's `bold` and
 * `block` fonts (MIT, see THIRD_PARTY_NOTICES.md): rows joined by "|", "#" for
 * a pixel.
 */

interface TitleFont {
  glyphs: Readonly<Record<string, string>>;
  height: number;
}

const LARGE_FONT: TitleFont = {
  glyphs: {
    "0": ".####.|##..##|##..##|##.###|###.##|##..##|.####.",
    "1": "..##|.###|####|..##|..##|..##|..##",
    "2": ".####.|##..##|....##|...##.|..##..|.##...|######",
    "3": ".####.|##..##|....##|..###.|....##|##..##|.####.",
    "4": "...###|..####|.##.##|##..##|######|....##|....##",
    "5": "######|##....|#####.|....##|....##|##..##|.####.",
    "6": "..###.|.##...|##....|#####.|##..##|##..##|.####.",
    "7": "######|....##|...##.|..##..|..##..|..##..|..##..",
    "8": ".####.|##..##|##..##|.####.|##..##|##..##|.####.",
    "9": ".####.|##..##|##..##|.#####|....##|...##.|.###..",
    A: ".####.|##..##|##..##|######|##..##|##..##|##..##",
    D: "####..|##.##.|##..##|##..##|##..##|##.##.|####..",
    E: "######|##....|##....|#####.|##....|##....|######",
    P: "#####.|##..##|##..##|#####.|##....|##....|##....",
    R: "#####.|##..##|##..##|#####.|##.##.|##..##|##..##",
    W: "##....##|##....##|##....##|##.##.##|########|###..###|##....##",
  },
  height: 7,
};

const SMALL_FONT: TitleFont = {
  glyphs: {
    "0": "###|#.#|#.#|#.#|###",
    "1": ".#.|##.|.#.|.#.|###",
    "2": "###|..#|###|#..|###",
    "3": "###|..#|.##|..#|###",
    "4": "#.#|#.#|###|..#|..#",
    "5": "###|#..|###|..#|###",
    "6": "###|#..|###|#.#|###",
    "7": "###|..#|..#|..#|..#",
    "8": "###|#.#|###|#.#|###",
    "9": "###|#.#|###|..#|###",
    A: ".##.|#..#|####|#..#|#..#",
    D: "###.|#..#|#..#|#..#|###.",
    E: "####|#...|###.|#...|####",
    P: "###.|#..#|###.|#...|#...",
    R: "###.|#..#|###.|#.#.|#..#",
    W: "#...#|#...#|#.#.#|##.##|#...#",
  },
  height: 5,
};

function titleGlyphs(text: string, font: TitleFont): string[][] {
  return Array.from(text, (letter) => font.glyphs[letter]?.split("|") ?? []);
}

/** The width in cells of `text`, letters one cell apart. */
function titleWidth(text: string, font: TitleFont): number {
  return titleGlyphs(text, font).reduce((width, rows) => width + (rows[0]?.length ?? 0) + 1, -1);
}

/** Draws `text` with its top left at (x, y); the ground shows between the pixels. */
function putTitle(
  canvas: Canvas,
  x: number,
  y: number,
  text: string,
  ink: Rgb,
  font: TitleFont,
): void {
  let left = x;
  for (const rows of titleGlyphs(text, font)) {
    const width = rows[0]?.length ?? 0;
    for (let row = 0; row < font.height; row += 2) {
      for (let column = 0; column < width; column += 1) {
        const upper = rows[row]?.[column] === "#";
        const lower = rows[row + 1]?.[column] === "#";
        if (upper || lower) {
          putText(
            canvas,
            left + column,
            y + row / 2,
            upper && lower ? "█" : upper ? "▀" : "▄",
            ink,
          );
        }
      }
    }
    left += width + 1;
  }
}

export { LARGE_FONT, putTitle, SMALL_FONT, titleWidth };

export type { TitleFont };
