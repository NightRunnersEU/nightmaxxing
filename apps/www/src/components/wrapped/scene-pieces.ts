import type { Piece } from "ascii.rest";

import { SCENE_IDS, type SceneId } from "./scene-ids";

/**
 * The scenes Wrapped can show: ascii.rest pieces (MIT, by @bas3line). Each is
 * its own lazy chunk, imported one by one: `ascii.rest/react` and loading by
 * name would ship all of the library's pieces.
 *
 * `nightmaxxing recap` draws the same scenes in the terminal, so this file
 * stays free of the DOM and of website assets (the stills are in scenes.ts).
 */

interface ScenePiece {
  /** Highlight colour picked from the scene's palette; readable on `ground`. */
  accent: string;
  /** The scene's own background, which it fades into. */
  ground: string;
  label: string;
  load: () => Promise<Piece>;
}

const SCENE_PIECES: Readonly<Record<SceneId, ScenePiece>> = {
  "aurora-fjord": {
    accent: "#6fe3a0",
    ground: "#05080f",
    label: "Aurora fjord",
    load: () => import("ascii.rest/pieces/aurora-fjord"),
  },
  "tokyo-rain": {
    accent: "#ff6fbe",
    ground: "#07060d",
    label: "Tokyo rain",
    load: () => import("ascii.rest/pieces/tokyo-rain"),
  },
  earthrise: {
    accent: "#7fb6f2",
    ground: "#030408",
    label: "Earthrise",
    load: () => import("ascii.rest/pieces/earthrise"),
  },
  "kyoto-dusk": {
    accent: "#f2a7bf",
    ground: "#0b0a16",
    label: "Kyoto dusk",
    load: () => import("ascii.rest/pieces/kyoto-dusk"),
  },
  "night-coast": {
    accent: "#ffd27c",
    ground: "#080b12",
    label: "Night coast",
    load: () => import("ascii.rest/pieces/night-coast"),
  },
  "lantern-lake": {
    accent: "#ffa83c",
    ground: "#04060d",
    label: "Lantern lake",
    load: () => import("ascii.rest/pieces/lantern-lake"),
  },
  "alpine-dawn": {
    accent: "#ffb98a",
    ground: "#090c18",
    label: "Alpine dawn",
    load: () => import("ascii.rest/pieces/alpine-dawn"),
  },
  "deep-reef": {
    accent: "#5fc9cf",
    ground: "#03101a",
    label: "Deep reef",
    load: () => import("ascii.rest/pieces/deep-reef"),
  },
  "ocean-sunset": {
    accent: "#ff8a9a",
    ground: "#0b0817",
    label: "Ocean sunset",
    load: () => import("ascii.rest/pieces/ocean-sunset"),
  },
  "marine-drive": {
    accent: "#ffb246",
    ground: "#07080f",
    label: "Marine drive",
    load: () => import("ascii.rest/pieces/marine-drive"),
  },
  "desert-night": {
    accent: "#a9c4ff",
    ground: "#04060c",
    label: "Desert night",
    load: () => import("ascii.rest/pieces/desert-night"),
  },
  "misty-forest": {
    accent: "#a8d2d0",
    ground: "#090f0e",
    label: "Misty forest",
    load: () => import("ascii.rest/pieces/misty-forest"),
  },
  "storm-plains": {
    accent: "#f0c868",
    ground: "#0b0912",
    label: "Storm plains",
    load: () => import("ascii.rest/pieces/storm-plains"),
  },
  "taj-dawn": {
    accent: "#f8c98e",
    ground: "#0d0a13",
    label: "Taj dawn",
    load: () => import("ascii.rest/pieces/taj-dawn"),
  },
  "varanasi-ghats": {
    accent: "#ff9f2a",
    ground: "#0b0812",
    label: "Varanasi ghats",
    load: () => import("ascii.rest/pieces/varanasi-ghats"),
  },
};

/** The scene `step` places after `id`, wrapping around. */
function neighborScene(id: SceneId, step: number): SceneId {
  const index = (SCENE_IDS.indexOf(id) + step + SCENE_IDS.length) % SCENE_IDS.length;

  return SCENE_IDS[index] ?? id;
}

export { neighborScene, SCENE_PIECES };

export type { ScenePiece };
