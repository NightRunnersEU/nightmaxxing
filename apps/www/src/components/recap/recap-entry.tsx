import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { meQueryOptions } from "../../lib/queries";
import { featuredWrappedYear, isWrappedSeason, wrappedPath } from "../../lib/wrapped";
import { RecapBanner } from "./recap-banner";

function dismissStorageKey(year: number): string {
  return `nightmaxxing-wrapped-${year}-dismissed`;
}

/**
 * The site-wide Wrapped banner: signed-in visitors, December and January, until
 * dismissed for the session. It links to their page, where Play starts the story.
 */
function RecapEntry({ now = new Date() }: { now?: Date }) {
  const viewer = useQuery(meQueryOptions).data?.user;
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [dismissed, setDismissed] = useState(false);
  const year = featuredWrappedYear(now);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(dismissStorageKey(year)) === "1") {
        setDismissed(true);
      }
    } catch {
      // Ignore storage errors in private browsing.
    }
  }, [year]);

  if (!viewer || dismissed || !isWrappedSeason(now)) {
    return null;
  }
  // Pointless on the page it links to, and the viewer's profile has its own link there.
  const own = [wrappedPath(viewer.login, year), `/${encodeURIComponent(viewer.login)}`];
  if (own.includes(pathname)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(dismissStorageKey(year), "1");
    } catch {
      // Ignore storage errors in private browsing.
    }
  };

  return <RecapBanner login={viewer.login} onDismiss={handleDismiss} year={year} />;
}

export { RecapEntry };
