import { Cause, Effect, Exit, Option, Queue, Terminal } from "effect";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { wrappedFixture } from "../../../www/src/lib/wrapped-fixture";
import { ENTER_SCREEN, KEY_HINT, LEAVE_SCREEN, playRecap, type RecapScreen } from "./player";
import { SCENE_PIECES } from "./wrapped";

const summary = wrappedFixture();
const exitListeners = process.listenerCount("exit");

afterEach(() => {
  expect(process.listenerCount("exit")).toBe(exitListeners);
});

function makeScreen(size: { columns: number; rows: number } = { columns: 80, rows: 24 }) {
  const writes: string[] = [];
  const screen: RecapScreen & { columns: number; rows: number } = {
    busy: false,
    ...size,
    write: (text) => {
      writes.push(text);
    },
  };
  return { screen, writes };
}

type Press = Partial<Terminal.Key> | "end" | (() => boolean);

/** Plays with `presses` typed in order; a function is waited for until it is true. */
function play(screen: RecapScreen, presses: readonly Press[]) {
  const program = Effect.gen(function* () {
    const keys = yield* Queue.make<Terminal.UserInput, Cause.Done>();
    const terminal = Terminal.make({
      columns: Effect.succeed(screen.columns),
      display: () => Effect.void,
      readInput: Effect.succeed(keys),
      readLine: Effect.die("not used"),
      rows: Effect.succeed(screen.rows),
    });
    const typing = Effect.gen(function* () {
      for (const press of presses) {
        if (typeof press === "function") {
          while (!press()) {
            yield* Effect.sleep(5);
          }
        } else if (press === "end") {
          Queue.endUnsafe(keys);
        } else {
          const key = { ctrl: false, meta: false, name: "", shift: false, ...press };
          Queue.offerUnsafe(keys, { input: Option.none(), key });
        }
      }
      return yield* Effect.never;
    });

    return yield* playRecap({
      colors: "rgb",
      screen,
      summary,
      urls: (id) => [`https://maxxing.nrght.eu/alice/wrapped/2026?scene=${id}`],
    }).pipe(Effect.provideService(Terminal.Terminal, terminal), Effect.raceFirst(typing));
  });

  return Effect.runPromiseExit(program);
}

const accentOf = (id: keyof typeof SCENE_PIECES) =>
  Number.parseInt(SCENE_PIECES[id].accent.slice(1), 16);

/** The text on screen, without colours and cursor moves. */
function visible(writes: readonly string[]): string {
  // oxlint-disable-next-line no-control-regex
  return writes.join("").replaceAll(/\x1b\[[?\d;]*[a-zA-Z]/g, "");
}

describe("playRecap", () => {
  it.each([{ name: "q" }, { name: "return" }, { meta: true, name: "escape" }])(
    "plays until $name and gives the terminal back",
    async (key) => {
      const { screen, writes } = makeScreen();
      const exit = await play(screen, [() => writes.length > 2, key]);

      expect(Exit.isSuccess(exit) && exit.value.scene.accent).toBe(accentOf(summary.persona.scene));
      expect(writes[0]).toBe(ENTER_SCREEN);
      expect(writes.at(-1)).toBe(LEAVE_SCREEN);
      expect(visible(writes)).toContain(KEY_HINT);
    },
  );

  it("changes the scene with the arrows, also when typed faster than it draws", async () => {
    const { screen, writes } = makeScreen();
    const exit = await play(screen, [
      { name: "left" },
      ...Array.from({ length: 3 }, () => ({ name: "right" })),
      () => visible(writes).includes("?scene=earthrise"),
      { name: "q" },
    ]);

    // The Builder opens with the first scene.
    expect(Exit.isSuccess(exit) && exit.value).toMatchObject({
      scene: { accent: accentOf("earthrise") },
      sceneId: "earthrise",
    });
  });

  it("is an interrupt when the input ends, as on Ctrl+C or a closed window", async () => {
    const { screen, writes } = makeScreen();
    const exit = await play(screen, [() => writes.length > 1, { ctrl: true, name: "c" }, "end"]);

    expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true);
    expect(writes.at(-1)).toBe(LEAVE_SCREEN);
  });

  it("gives the terminal back when a frame fails", async () => {
    const { screen, writes } = makeScreen();
    let frames = 0;
    const failing: RecapScreen = {
      ...screen,
      get columns() {
        frames += 1;
        if (frames > 3) {
          throw new Error("no size");
        }
        return 80;
      },
    };
    const exit = await play(failing, [() => false]);

    expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain("no size");
    expect(writes.at(-1)).toBe(LEAVE_SCREEN);
  });

  it("starts over on a resize, and says so when the window is too small", async () => {
    const { screen, writes } = makeScreen({ columns: 120, rows: 40 });
    const shrink = () => {
      if (writes.length > 2) {
        screen.columns = 40;
        screen.rows = 10;
      }
      return screen.columns === 40;
    };
    await play(screen, [shrink, () => visible(writes).includes("Needs"), { name: "q" }]);

    const cleared = writes.filter((text) => text.includes("\x1b[2J") && text !== ENTER_SCREEN);
    expect(cleared).toHaveLength(2);
    // Centred: ten columns either side of the widest card.
    expect(cleared[0]).toContain("\x1b[1;11H");
    expect(visible(cleared.slice(1))).toMatch(/Needs a window of 80x24.*q quit/s);
  });

  it("draws everything again now and then, for cells the terminal lost", async () => {
    const { screen, writes } = makeScreen();
    const heading = () => visible(writes).split("Top models by").length - 1;
    await play(screen, [() => heading() > 1, { name: "q" }]);

    // The heading never changes, and nothing was cleared for it.
    expect(heading()).toBe(2);
    expect(writes.filter((text) => text.includes("\x1b[2J"))).toHaveLength(2);
  });

  it("waits while the terminal is still busy with the last frame", async () => {
    const { screen, writes } = makeScreen();
    let asked = 0;
    const busy: RecapScreen = {
      ...screen,
      get busy() {
        asked += 1;
        return true;
      },
    };
    await play(busy, [() => asked > 2, { name: "q" }]);

    expect(writes).toEqual([ENTER_SCREEN, LEAVE_SCREEN]);
  });
});
