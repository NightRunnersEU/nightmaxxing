/**
 * The ascii.rest scenes are grids of three dot glyphs. Every surface (the live
 * canvas, the pre-rendered stills, exported PNGs and link previews) draws them
 * as circles of these radii instead of text, so a scene looks the same
 * everywhere, whatever fonts the machine has.
 */

/** Dot radius in cells, by glyph. */
const DOT_RADIUS: Readonly<Record<string, number>> = { "·": 0.16, "•": 0.32, "●": 0.46 };
const DOT_GLYPHS = Object.keys(DOT_RADIUS);

/** The radius of a glyph's dot; 0 for an empty cell. An unknown glyph is drawn as a middle dot. */
function dotRadius(glyph: string): number {
  return glyph === " " ? 0 : (DOT_RADIUS[glyph] ?? DOT_RADIUS["•"] ?? 0);
}

export { DOT_GLYPHS, dotRadius };
