import { X } from "@phosphor-icons/react/ssr";
import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";

import { SCENES } from "../wrapped/scenes";

interface RecapBannerProps {
  login: string;
  onDismiss: () => void;
  year: number;
}

const BANNER_SCENE = "aurora-fjord";

/** Compact site-wide strip that leads to the viewer's Wrapped, over a still slice of a scene. */
function RecapBanner({ login, onDismiss, year }: RecapBannerProps) {
  const scene = SCENES[BANNER_SCENE];

  return (
    <div
      aria-label={`${year} Wrapped`}
      className="wr-dark tm-banner border-b border-border"
      role="region"
      style={
        { "--accent": scene.accent, "--banner-still": `url("${scene.still}")` } as CSSProperties
      }
    >
      <div className="relative mx-4 flex h-11 max-w-5xl items-center justify-between gap-3 overflow-hidden border-x border-border px-4 lg:mx-auto">
        <div aria-hidden="true" className="tm-banner-beam" />
        <Link
          className="flex min-w-0 flex-1 items-center gap-3 text-xs font-semibold"
          params={{ user: login, year: String(year) }}
          to="/$user/wrapped/$year"
        >
          <span className="shrink-0 text-accent">&gt;_ {year} Wrapped</span>
          <span className="truncate text-foreground/80 max-sm:hidden">
            Your year in tokens is ready.
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            className="tm-btn-press text-xs font-semibold whitespace-nowrap hover:text-accent"
            params={{ user: login, year: String(year) }}
            to="/$user/wrapped/$year"
          >
            [ See yours ]
          </Link>
          <button
            aria-label="Hide Wrapped banner"
            className="tm-btn-press flex size-7 items-center justify-center text-foreground/70 hover:text-foreground"
            onClick={onDismiss}
            type="button"
          >
            <X aria-hidden="true" className="size-3.5" weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}

export { RecapBanner };
export type { RecapBannerProps };
