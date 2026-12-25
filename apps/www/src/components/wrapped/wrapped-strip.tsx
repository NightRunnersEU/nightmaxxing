import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";

import { featuredWrappedYear, isWrappedSeason } from "../../lib/wrapped";
import { SCENES } from "./scenes";

/**
 * A profile's way into its Wrapped, over a slice of a scene. December and
 * January, for profiles with usage in the year it leads to.
 */
function WrappedStrip({
  firstDate,
  lastDate,
  login,
  now = new Date(),
}: {
  /** First and last day of the profile's usage; null without any. */
  firstDate: string | null;
  lastDate: string | null;
  login: string;
  now?: Date;
}) {
  const year = featuredWrappedYear(now);
  const active =
    firstDate !== null &&
    lastDate !== null &&
    firstDate <= `${year}-12-31` &&
    lastDate >= `${year}-01-01`;
  if (!active || !isWrappedSeason(now)) {
    return null;
  }
  const scene = SCENES["aurora-fjord"];

  return (
    <Link
      className="wr-dark wr-strip"
      params={{ user: login, year: String(year) }}
      style={
        { "--accent": scene.accent, "--banner-still": `url("${scene.still}")` } as CSSProperties
      }
      to="/$user/wrapped/$year"
    >
      <span aria-hidden="true" className="tm-banner-beam" />
      <span className="min-w-0 truncate">
        <span className="text-accent">&gt;_ {year} Wrapped</span>
        <span className="text-foreground/80 max-sm:hidden"> {login}’s year in tokens</span>
      </span>
      <span className="shrink-0">[ ▶ Play ]</span>
    </Link>
  );
}

export { WrappedStrip };
