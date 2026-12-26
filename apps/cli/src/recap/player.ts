import { Clock, Effect, Queue, Terminal } from "effect";

import {
  CARD_GROUND,
  drawCard,
  FOREGROUND,
  MAX_CARD_COLS,
  MIN_CARD_COLS,
  MIN_CARD_ROWS,
  MUTED,
} from "./card";
import {
  createCanvas,
  putText,
  renderChanges,
  truncate,
  type Canvas,
  type ColorMode,
} from "./canvas";
import { loadTerminalScene, type TerminalScene } from "./scene";
import { neighborScene, type SceneId, type WrappedSummary } from "./wrapped";

/**
 * Plays the card full screen until a key ends it. It is one scoped effect: the
 * alternate screen and raw mode are released however it ends (a key, Ctrl+C, a
 * signal, a closed terminal, a failed frame), and the CLI's runMain keeps
 * owning signals and exit codes. So no timers and no process.exit in here: a
 * throw inside a timer would skip the release.
 */

/** Where the player draws: stdout, or a stand-in for tests. */
interface RecapScreen {
  /** Earlier output is still waiting to be sent, as over a slow SSH link. */
  readonly busy: boolean;
  readonly columns: number;
  readonly rows: number;
  readonly write: (text: string) => void;
}

interface PlayerOptions {
  colors: ColorMode;
  screen: RecapScreen;
  summary: WrappedSummary;
  /** The links for a card showing `scene`, best first (see CardOptions). */
  urls: (scene: SceneId) => readonly string[];
}

/** What was on screen at the end, so the card left behind is the same picture. */
interface PlayerResult {
  scene: TerminalScene;
  sceneId: SceneId;
  seconds: number;
}

// The alternate screen, a hidden cursor, and no wrapping: a glyph that a
// terminal draws two cells wide then only clips its own row.
const ENTER_SCREEN = "\x1b[?1049h\x1b[?25l\x1b[?7l\x1b[2J";
const LEAVE_SCREEN = "\x1b[0m\x1b[?7h\x1b[?25h\x1b[?1049l";
// Terminals that know these show a frame only once it is complete.
const BEGIN_FRAME = "\x1b[?2026h";
const END_FRAME = "\x1b[?2026l";

const FRAME_MS = 80;
/**
 * Every so many frames, about two seconds, everything is drawn again: a window
 * resized there and back between two frames loses cells without a trace.
 */
const FULL_REDRAW_FRAMES = 25;
/** How long the heatmap and the bars take to fill in. */
const INTRO_SECONDS = 1.6;
const KEY_HINT = "←/→ change scene · q quit";
const QUIT_KEYS = new Set(["enter", "escape", "q", "return"]);

const stdoutScreen: RecapScreen = {
  get busy() {
    return process.stdout.writableNeedDrain;
  },
  get columns() {
    return process.stdout.columns ?? MIN_CARD_COLS;
  },
  get rows() {
    return process.stdout.rows ?? MIN_CARD_ROWS;
  },
  write: (text) => {
    process.stdout.write(text);
  },
};

function alternateScreen(screen: RecapScreen) {
  const leave = () => screen.write(LEAVE_SCREEN);

  return Effect.acquireRelease(
    Effect.sync(() => {
      // Only a backup: an exit that skips the release still restores the terminal.
      process.once("exit", leave);
      screen.write(ENTER_SCREEN);
    }),
    () =>
      Effect.sync(() => {
        process.off("exit", leave);
        leave();
      }),
  );
}

/** Fast at first, then settling, from 0 to 1. */
function introProgress(seconds: number): number {
  return 1 - (1 - Math.min(1, seconds / INTRO_SECONDS)) ** 3;
}

/** The frame for the terminal's current size: the card and the key hint under it. */
function drawFrame(
  { colors, screen, summary, urls }: PlayerOptions,
  { scene, sceneId, seconds }: PlayerResult,
): Canvas {
  const cols = Math.min(MAX_CARD_COLS, screen.columns);
  const { rows } = screen;
  const frame = createCanvas(cols, rows, CARD_GROUND);
  if (cols < MIN_CARD_COLS || rows < MIN_CARD_ROWS) {
    const message = `Needs a window of ${MIN_CARD_COLS}x${MIN_CARD_ROWS}`;
    putText(frame, 1, 0, truncate(message, cols - 2), FOREGROUND);
    putText(frame, 1, Math.min(1, rows - 1), truncate("q quit", cols - 2), MUTED);
    return frame;
  }

  const card = drawCard({
    colors,
    cols,
    progress: introProgress(seconds),
    rows,
    scene,
    seconds,
    summary,
    urls: urls(sceneId),
  });
  card.glyphs.forEach((glyph, cell) => {
    frame.glyphs[cell] = glyph;
  });
  frame.bold.set(card.bold);
  frame.ground.set(card.ground);
  frame.ink.set(card.ink);
  putText(frame, 2, card.rows, KEY_HINT, MUTED);

  return frame;
}

function playRecap(options: PlayerOptions) {
  const { colors, screen, summary } = options;

  return Effect.scoped(
    Effect.gen(function* () {
      const terminal = yield* Terminal.Terminal;
      const loadScene = (id: SceneId) => Effect.promise(() => loadTerminalScene(id));
      let sceneId: SceneId = summary.persona.scene;
      let seconds = 0;
      // Before the screen changes, so the first frame is a whole card.
      yield* loadScene(sceneId);

      yield* alternateScreen(screen);
      const keys = yield* terminal.readInput;
      const startedAt = yield* Clock.currentTimeMillis;

      const readKeys = Effect.gen(function* () {
        while (true) {
          const { key } = yield* Queue.take(keys);
          // Not `meta`: Node reports a lone Escape with it.
          if (key.ctrl) {
            continue;
          }
          if (QUIT_KEYS.has(key.name)) {
            return;
          }
          // Only noted here: building a scene blocks, and a held arrow key
          // passes many of them before the key that quits.
          if (key.name === "left" || key.name === "right") {
            sceneId = neighborScene(sceneId, key.name === "left" ? -1 : 1);
          }
        }
        // The terminal ends the input on Ctrl+C, Ctrl+D and when it is closed.
      }).pipe(Effect.catch(() => Effect.interrupt));

      const drawFrames = Effect.gen(function* () {
        let shown: Canvas | null = null;
        let size = "";
        for (let frames = 0; ; frames += 1) {
          const id = sceneId;
          const scene = yield* loadScene(id);
          seconds = ((yield* Clock.currentTimeMillis) - startedAt) / 1000;
          if (!screen.busy) {
            const { columns, rows } = screen;
            const resized = size !== `${columns}x${rows}`;
            size = `${columns}x${rows}`;
            const frame = drawFrame(options, { scene, sceneId: id, seconds });
            const left = Math.max(0, (columns - frame.cols) >> 1);
            const redraw = resized || frames % FULL_REDRAW_FRAMES === 0;
            const changes = renderChanges(redraw ? null : shown, frame, colors, left);
            shown = changes.shown;
            if (changes.output !== "") {
              // A resize moves the card, so what was drawn before has to go.
              const clear = resized ? "\x1b[0m\x1b[2J" : "";
              screen.write(`${BEGIN_FRAME}${clear}${changes.output}${END_FRAME}`);
            }
          }
          yield* Effect.sleep(FRAME_MS);
        }
      });

      yield* Effect.raceFirst(readKeys, drawFrames);
      return { scene: yield* loadScene(sceneId), sceneId, seconds } satisfies PlayerResult;
    }),
  );
}

export { ENTER_SCREEN, KEY_HINT, LEAVE_SCREEN, playRecap, stdoutScreen };

export type { PlayerOptions, PlayerResult, RecapScreen };
