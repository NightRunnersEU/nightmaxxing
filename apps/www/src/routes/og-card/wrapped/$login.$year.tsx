import { createFileRoute, notFound } from "@tanstack/react-router";

import { WrappedCard } from "../../../components/wrapped/wrapped-card";
import { parseWrappedYear } from "../../../lib/wrapped";
import { loadPublicWrapped } from "../../../lib/wrapped-data";

/** The HTML the Wrapped preview PNG (`/og/wrapped/:login/:year.png`) is captured from. */
const Route = createFileRoute("/og-card/wrapped/$login/$year")({
  loader: async ({ params }) => {
    const now = new Date();
    const year = parseWrappedYear(params.year, now);
    const summary = year === null ? null : await loadPublicWrapped(params.login, year, now);
    if (summary === null) {
      throw notFound();
    }

    return { summary };
  },
  head: () => ({
    meta: [{ content: "noindex", name: "robots" }],
  }),
  component: WrappedOgCardPage,
});

function WrappedOgCardPage() {
  const { summary } = Route.useLoaderData();

  return (
    <div className="h-157.5 w-300 overflow-hidden" data-og-card id="og-card">
      <WrappedCard format="wide" scene={summary.persona.scene} summary={summary} />
    </div>
  );
}

export { Route };
