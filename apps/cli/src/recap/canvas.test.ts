import { describe, expect, it } from "vite-plus/test";

import {
  createCanvas,
  plainText,
  putText,
  renderChanges,
  renderRows,
  tint,
  truncate,
  type Canvas,
} from "./canvas";

const ESCAPE = "\x1b";

/** A terminal that understands cursor moves and 24-bit colours: what a user would see. */
function makeScreen(cols: number, rows: number) {
  const cells = Array.from({ length: rows }, () => Array<string>(cols).fill("empty"));
  let [x, y, style] = [0, 0, ""];

  return {
    cells,
    feed(output: string) {
      for (const [, position, codes, glyph] of output.matchAll(
        // oxlint-disable-next-line no-control-regex
        /\x1b\[([\d;]+)H|\x1b\[([\d;]+)m|([^\x1b])/gu,
      )) {
        if (position !== undefined) {
          [y = 0, x = 0] = position.split(";").map((value) => Number(value) - 1);
        } else if (codes !== undefined) {
          style = codes;
        } else {
          cells[y]![x] = `${glyph} ${style}`;
          x += 1;
        }
      }
    },
  };
}

function snapshot(canvas: Canvas) {
  const screen = makeScreen(canvas.cols, canvas.rows);
  screen.feed(
    renderRows(canvas, "rgb")
      .map((row, index) => `${ESCAPE}[${index + 1};1H${row}`)
      .join(""),
  );
  return screen.cells;
}

function canvasWith(text: string, ink = 0xffffff): Canvas {
  const canvas = createCanvas(24, 3, 0x101010);
  putText(canvas, 1, 1, text, ink, { bold: true });
  return canvas;
}

describe("renderChanges", () => {
  it("leaves the screen as a full redraw would", () => {
    const frames = [
      canvasWith("one two three"),
      canvasWith("one 2wo thr33"),
      canvasWith("", 0x00ff00),
      canvasWith("a longer line of text", 0x00ff00),
    ];
    const screen = makeScreen(24, 3);
    let shown: Canvas | null = null;
    for (const frame of frames) {
      const expected = snapshot(frame);
      const changes = renderChanges(shown, frame, "rgb");
      shown = changes.shown;
      screen.feed(changes.output);
      expect(screen.cells).toEqual(expected);
    }
  });

  it("sends only the changed cells, and nothing for an equal frame", () => {
    const { shown } = renderChanges(null, canvasWith("one two three"), "rgb");
    const { output } = renderChanges(shown, canvasWith("one two thrXe"), "rgb", 5);

    expect(output).toBe(
      `${ESCAPE}[2;18H${ESCAPE}[0;1;38;2;255;255;255;48;2;16;16;16mX${ESCAPE}[0m`,
    );
    expect(renderChanges(shown, canvasWith("one two thrXe"), "rgb").output).toBe("");
  });

  it("skips a colour's small steps but not where they lead", () => {
    let { shown } = renderChanges(null, canvasWith("dot", 0x505050), "rgb");
    const outputs = [0x525252, 0x545454, 0x565656, 0x585858].map((ink) => {
      const changes = renderChanges(shown, canvasWith("dot", ink), "rgb");
      shown = changes.shown;
      return changes.output;
    });

    expect(outputs.map((output) => output !== "")).toEqual([false, false, false, true]);
  });
});

describe("renderRows", () => {
  it("maps colours to the xterm palette for terminals without 24-bit colour", () => {
    const codes = [0x000000, 0xffffff, 0xff0000, 0x5f87af, 0x808080].map((ink) => {
      const canvas = createCanvas(1, 1, 0x000000);
      putText(canvas, 0, 0, "x", ink);
      return /38;5;(\d+);48;5;16m/.exec(renderRows(canvas, "256")[0] ?? "")?.[1];
    });

    expect(codes).toEqual(["16", "231", "196", "67", "244"]);
  });
});

describe("text on the canvas", () => {
  it("drops what falls outside", () => {
    const canvas = createCanvas(4, 1, 0);
    putText(canvas, -1, 0, "abcdefgh", 0xffffff);
    putText(canvas, 0, 7, "nowhere", 0xffffff);
    tint(canvas, { height: 9, width: 9, x: -2, y: -2 }, 0x000000, 1);

    expect(canvas.glyphs).toEqual(["b", "c", "d", "e"]);
    expect([...canvas.ink]).toEqual([0, 0, 0, 0]);
  });

  it("never lets a name move the cursor or take two cells", () => {
    expect(plainText(`gpt${ESCAPE}[2J\n模型é`)).toBe("gpt?[2J???é");
    expect([truncate("claude-opus-5", 8), truncate("codex", 8)]).toEqual(["claude-…", "codex"]);
  });
});
