import type { Piece } from "ascii.rest";

import alpineDawnStill from "../../assets/scenes/alpine-dawn.svg?url";
import auroraFjordStill from "../../assets/scenes/aurora-fjord.svg?url";
import deepReefStill from "../../assets/scenes/deep-reef.svg?url";
import desertNightStill from "../../assets/scenes/desert-night.svg?url";
import earthriseStill from "../../assets/scenes/earthrise.svg?url";
import kyotoDuskStill from "../../assets/scenes/kyoto-dusk.svg?url";
import lanternLakeStill from "../../assets/scenes/lantern-lake.svg?url";
import marineDriveStill from "../../assets/scenes/marine-drive.svg?url";
import mistyForestStill from "../../assets/scenes/misty-forest.svg?url";
import nightCoastStill from "../../assets/scenes/night-coast.svg?url";
import oceanSunsetStill from "../../assets/scenes/ocean-sunset.svg?url";
import stormPlainsStill from "../../assets/scenes/storm-plains.svg?url";
import tajDawnStill from "../../assets/scenes/taj-dawn.svg?url";
import tokyoRainStill from "../../assets/scenes/tokyo-rain.svg?url";
import varanasiGhatsStill from "../../assets/scenes/varanasi-ghats.svg?url";
import { SCENE_IDS, type SceneId } from "./scene-ids";

/**
 * The scenes Wrapped can show: ascii.rest pieces (MIT, by @bas3line). Each is
 * its own lazy chunk, imported one by one: `ascii.rest/react` and loading by
 * name would ship all of the library's pieces.
 */

interface Scene {
  /** Highlight colour picked from the scene's palette; readable on `ground`. */
  accent: string;
  /** The scene's own background, which it fades into. */
  ground: string;
  label: string;
  load: () => Promise<Piece>;
  /** The pre-rendered first frame (see script/render-scenes.ts). */
  still: string;
}

const SCENES: Readonly<Record<SceneId, Scene>> = {
  "aurora-fjord": {
    accent: "#6fe3a0",
    ground: "#05080f",
    label: "Aurora fjord",
    load: () => import("ascii.rest/pieces/aurora-fjord"),
    still: auroraFjordStill,
  },
  "tokyo-rain": {
    accent: "#ff6fbe",
    ground: "#07060d",
    label: "Tokyo rain",
    load: () => import("ascii.rest/pieces/tokyo-rain"),
    still: tokyoRainStill,
  },
  earthrise: {
    accent: "#7fb6f2",
    ground: "#030408",
    label: "Earthrise",
    load: () => import("ascii.rest/pieces/earthrise"),
    still: earthriseStill,
  },
  "kyoto-dusk": {
    accent: "#f2a7bf",
    ground: "#0b0a16",
    label: "Kyoto dusk",
    load: () => import("ascii.rest/pieces/kyoto-dusk"),
    still: kyotoDuskStill,
  },
  "night-coast": {
    accent: "#ffd27c",
    ground: "#080b12",
    label: "Night coast",
    load: () => import("ascii.rest/pieces/night-coast"),
    still: nightCoastStill,
  },
  "lantern-lake": {
    accent: "#ffa83c",
    ground: "#04060d",
    label: "Lantern lake",
    load: () => import("ascii.rest/pieces/lantern-lake"),
    still: lanternLakeStill,
  },
  "alpine-dawn": {
    accent: "#ffb98a",
    ground: "#090c18",
    label: "Alpine dawn",
    load: () => import("ascii.rest/pieces/alpine-dawn"),
    still: alpineDawnStill,
  },
  "deep-reef": {
    accent: "#5fc9cf",
    ground: "#03101a",
    label: "Deep reef",
    load: () => import("ascii.rest/pieces/deep-reef"),
    still: deepReefStill,
  },
  "ocean-sunset": {
    accent: "#ff8a9a",
    ground: "#0b0817",
    label: "Ocean sunset",
    load: () => import("ascii.rest/pieces/ocean-sunset"),
    still: oceanSunsetStill,
  },
  "marine-drive": {
    accent: "#ffb246",
    ground: "#07080f",
    label: "Marine drive",
    load: () => import("ascii.rest/pieces/marine-drive"),
    still: marineDriveStill,
  },
  "desert-night": {
    accent: "#a9c4ff",
    ground: "#04060c",
    label: "Desert night",
    load: () => import("ascii.rest/pieces/desert-night"),
    still: desertNightStill,
  },
  "misty-forest": {
    accent: "#a8d2d0",
    ground: "#090f0e",
    label: "Misty forest",
    load: () => import("ascii.rest/pieces/misty-forest"),
    still: mistyForestStill,
  },
  "storm-plains": {
    accent: "#f0c868",
    ground: "#0b0912",
    label: "Storm plains",
    load: () => import("ascii.rest/pieces/storm-plains"),
    still: stormPlainsStill,
  },
  "taj-dawn": {
    accent: "#f8c98e",
    ground: "#0d0a13",
    label: "Taj dawn",
    load: () => import("ascii.rest/pieces/taj-dawn"),
    still: tajDawnStill,
  },
  "varanasi-ghats": {
    accent: "#ff9f2a",
    ground: "#0b0812",
    label: "Varanasi ghats",
    load: () => import("ascii.rest/pieces/varanasi-ghats"),
    still: varanasiGhatsStill,
  },
};

/** The scene `step` places after `id`, wrapping around. */
function neighborScene(id: SceneId, step: number): SceneId {
  const index = (SCENE_IDS.indexOf(id) + step + SCENE_IDS.length) % SCENE_IDS.length;

  return SCENE_IDS[index] ?? id;
}

export { neighborScene, SCENES };

export type { Scene };
