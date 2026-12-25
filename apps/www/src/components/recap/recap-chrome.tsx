import { X } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

import { SITE_NAME } from "../../lib/site";

function prefersReducedMotion() {
  return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

interface RecapHeaderProps {
  children?: ReactNode;
  login: string;
  onClose: () => void;
}

function RecapHeader({ children, login, onClose }: RecapHeaderProps) {
  return (
    <div className="mt-2 flex h-10 items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="tm-site-name shrink-0 text-xs font-semibold text-foreground/90">
          <span className="text-accent">&gt;_</span> {SITE_NAME}
        </span>
        <span className="tm-site-name text-xs text-foreground/45">/</span>
        <span className="truncate text-xs text-foreground/75">@{login}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {children}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Wrapped"
          aria-keyshortcuts="Escape"
          className="tm-btn-press flex size-9 items-center justify-center text-foreground/75 hover:bg-foreground/10 hover:text-foreground"
        >
          <X className="size-4" weight="bold" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export { prefersReducedMotion, RecapHeader };
