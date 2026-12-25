import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { UserId, type MeResponse } from "@nightmaxxing/api-contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { queryKeys } from "../../lib/queries";
import { RecapEntry } from "./recap-entry";

const DECEMBER = new Date("2026-12-10T12:00:00Z");
const ME: MeResponse = {
  user: { avatarUrl: null, id: UserId.make("user_1"), login: "alice", name: null },
};

async function renderEntry(me: MeResponse | null | undefined, now = DECEMBER, path = "/stats") {
  const client = new QueryClient();
  if (me !== undefined) client.setQueryData(queryKeys.me, me);
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    routeTree: createRootRoute({ component: () => <RecapEntry now={now} /> }),
  });
  await router.load();

  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("RecapEntry", () => {
  it("stays hidden while the viewer is loading and when signed out", async () => {
    expect(await renderEntry(undefined)).not.toContain("Wrapped");
    expect(await renderEntry(null)).not.toContain("Wrapped");
  });

  it("links a signed-in viewer to their own year", async () => {
    const markup = await renderEntry(ME);

    expect(markup).toContain("2026 Wrapped");
    expect(markup).toContain('href="/alice/wrapped/2026"');
  });

  it("still points at the year that ended in January, then goes away", async () => {
    expect(await renderEntry(ME, new Date("2027-01-15T12:00:00Z"))).toContain("2026 Wrapped");
    expect(await renderEntry(ME, new Date("2027-02-01T12:00:00Z"))).not.toContain("Wrapped");
    expect(await renderEntry(ME, new Date("2026-07-01T12:00:00Z"))).not.toContain("Wrapped");
  });

  it("is not shown where the viewer already has the link", async () => {
    expect(await renderEntry(ME, DECEMBER, "/alice/wrapped/2026")).not.toContain("Wrapped");
    expect(await renderEntry(ME, DECEMBER, "/alice")).not.toContain("Wrapped");
    expect(await renderEntry(ME, DECEMBER, "/bob/wrapped/2026")).toContain("2026 Wrapped");
  });
});
