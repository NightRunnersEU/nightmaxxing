// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished, vi } from "vite-plus/test";

import type { WrappedSummary } from "../../lib/wrapped";
import { FIXTURE_DAILY, wrappedFixture } from "../../lib/wrapped-fixture";
import { RecapDialog } from "./recap-dialog";

function renderDialog(summary: WrappedSummary, onClose = vi.fn()) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
    client.clear();
    vi.unstubAllGlobals();
  });
  act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <RecapDialog onClose={onClose} scene="aurora-fjord" summary={summary} />
      </QueryClientProvider>,
    );
  });
  return { dialog: document.querySelector<HTMLDialogElement>("dialog[open]")!, onClose };
}

// Flush React Query's scheduled notifications inside act.
async function waitForUpdate(check: () => void) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
      check();
    },
    { timeout: 5000 },
  );
}

function press(dialog: HTMLElement, key: string) {
  act(() => {
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key }));
  });
}

/** The id of the slide on screen, not one still animating out. */
function currentSlide(dialog: HTMLElement): string | undefined {
  return dialog.querySelector<HTMLElement>("[data-card]:not([data-leaving])")?.dataset["card"];
}

it("plays a public story that names @login and the year, never “you”", async () => {
  const { dialog } = renderDialog(wrappedFixture());
  await waitForUpdate(() => expect(currentSlide(dialog)).toBe("intro"));
  expect(dialog.getAttribute("aria-label")).toBe("alice’s 2026 Wrapped");
  expect(document.body.style.overflow).toBe("hidden");

  const total = dialog.querySelectorAll(".tm-progress-seg").length;
  const seen: string[] = [];
  for (let step = 0; step < total; step += 1) {
    const slide = dialog.querySelector<HTMLElement>("[data-card]:not([data-leaving])");
    seen.push(slide?.dataset["card"] ?? "");
    expect(slide?.textContent).not.toMatch(/\byour?\b|this year/i);
    press(dialog, "ArrowRight");
  }

  // Four active days are too few for a persona, so that slide stays out.
  expect(seen).toEqual([
    "intro",
    "total",
    "spend",
    "peakMonth",
    "dailyPulse",
    "models",
    "timeline",
    "agents",
    "cadence",
    "cache",
    "yourCard",
  ]);
  press(dialog, "ArrowLeft");
  expect(currentSlide(dialog)).toBe("cache");
});

it("keeps to the slides one day of unpriced usage can fill", async () => {
  const { dialog } = renderDialog(
    wrappedFixture({
      daily: { ...FIXTURE_DAILY, days: [{ ...FIXTURE_DAILY.days[0]!, spendUsd: 0 }] },
    }),
  );
  await waitForUpdate(() => expect(currentSlide(dialog)).toBe("intro"));

  expect(
    [...dialog.querySelectorAll(".tm-progress-seg")].map((segment) =>
      segment.getAttribute("aria-label"),
    ),
  ).toEqual(["1. Intro", "2. Total tokens", "3. Cache", "4. Year in review"]);
});

it("labels the running total with the days it covers and compares months only when it can", async () => {
  const [first, ...rest] = FIXTURE_DAILY.days;
  const { dialog } = renderDialog(
    // April is unpriced, so only August has spend to show.
    wrappedFixture({ daily: { ...FIXTURE_DAILY, days: [{ ...first!, spendUsd: 0 }, ...rest] } }),
  );
  await waitForUpdate(() => expect(currentSlide(dialog)).toBe("intro"));
  press(dialog, "ArrowRight");

  expect(dialog.querySelector('[data-card="total"]')?.textContent).toContain("Apr 24 – Aug 11");
  expect(dialog.querySelector('[aria-label$="Biggest month"]')).toBeNull();
});

it("closes from its button, after the exit animation", async () => {
  const { dialog, onClose } = renderDialog(wrappedFixture());
  await waitForUpdate(() => expect(currentSlide(dialog)).toBe("intro"));
  act(() => dialog.querySelector<HTMLButtonElement>('[aria-label="Close Wrapped"]')!.click());

  await waitForUpdate(() => expect(onClose).toHaveBeenCalledOnce());
});
