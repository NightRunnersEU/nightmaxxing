import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { WrappedStrip } from "./wrapped-strip";

async function render(props: Partial<Parameters<typeof WrappedStrip>[0]> = {}) {
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: createRootRoute({
      component: () => (
        <WrappedStrip
          firstDate="2026-04-24"
          lastDate="2026-12-24"
          login="alice"
          now={new Date("2026-12-25T12:00:00Z")}
          {...props}
        />
      ),
    }),
  });
  await router.load();

  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe("WrappedStrip", () => {
  it("leads to the profile's year in December and January", async () => {
    expect(await render()).toContain('href="/alice/wrapped/2026"');
    expect(await render({ now: new Date("2027-01-20T12:00:00Z") })).toContain("2026 Wrapped");
    expect(await render({ now: new Date("2026-08-01T12:00:00Z") })).not.toContain("Wrapped");
  });

  it("stays away when that year has no usage", async () => {
    expect(await render({ firstDate: null, lastDate: null })).not.toContain("Wrapped");
    expect(await render({ firstDate: "2025-01-01", lastDate: "2025-11-20" })).not.toContain(
      "Wrapped",
    );
    // Someone who only started in January has nothing in the featured year.
    expect(
      await render({
        firstDate: "2027-01-03",
        lastDate: "2027-01-10",
        now: new Date("2027-01-20T12:00:00Z"),
      }),
    ).not.toContain("Wrapped");
  });
});
