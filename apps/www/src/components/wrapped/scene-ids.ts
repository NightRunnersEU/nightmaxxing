/** The ascii.rest scenes Wrapped offers, in carousel order. */
const SCENE_IDS = [
  "aurora-fjord",
  "tokyo-rain",
  "earthrise",
  "kyoto-dusk",
  "night-coast",
  "lantern-lake",
  "alpine-dawn",
  "deep-reef",
  "ocean-sunset",
  "marine-drive",
  "desert-night",
  "misty-forest",
  "storm-plains",
  "taj-dawn",
  "varanasi-ghats",
] as const;

type SceneId = (typeof SCENE_IDS)[number];

export { SCENE_IDS };

export type { SceneId };
