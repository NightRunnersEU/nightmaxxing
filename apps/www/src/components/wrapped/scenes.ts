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
import type { SceneId } from "./scene-ids";
import { neighborScene, SCENE_PIECES, type ScenePiece } from "./scene-pieces";

/** The scenes as the website shows them: each piece with its pre-rendered still. */
interface Scene extends ScenePiece {
  /** The pre-rendered first frame (see script/render-scenes.ts). */
  still: string;
}

const SCENES: Readonly<Record<SceneId, Scene>> = {
  "aurora-fjord": { ...SCENE_PIECES["aurora-fjord"], still: auroraFjordStill },
  "tokyo-rain": { ...SCENE_PIECES["tokyo-rain"], still: tokyoRainStill },
  earthrise: { ...SCENE_PIECES.earthrise, still: earthriseStill },
  "kyoto-dusk": { ...SCENE_PIECES["kyoto-dusk"], still: kyotoDuskStill },
  "night-coast": { ...SCENE_PIECES["night-coast"], still: nightCoastStill },
  "lantern-lake": { ...SCENE_PIECES["lantern-lake"], still: lanternLakeStill },
  "alpine-dawn": { ...SCENE_PIECES["alpine-dawn"], still: alpineDawnStill },
  "deep-reef": { ...SCENE_PIECES["deep-reef"], still: deepReefStill },
  "ocean-sunset": { ...SCENE_PIECES["ocean-sunset"], still: oceanSunsetStill },
  "marine-drive": { ...SCENE_PIECES["marine-drive"], still: marineDriveStill },
  "desert-night": { ...SCENE_PIECES["desert-night"], still: desertNightStill },
  "misty-forest": { ...SCENE_PIECES["misty-forest"], still: mistyForestStill },
  "storm-plains": { ...SCENE_PIECES["storm-plains"], still: stormPlainsStill },
  "taj-dawn": { ...SCENE_PIECES["taj-dawn"], still: tajDawnStill },
  "varanasi-ghats": { ...SCENE_PIECES["varanasi-ghats"], still: varanasiGhatsStill },
};

export { neighborScene, SCENES };

export type { Scene };
