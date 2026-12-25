// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vite-plus/test";

import type { WrappedSummary } from "../../lib/wrapped";
import { wrappedFixture } from "../../lib/wrapped-fixture";
import { renderCard } from "../recap/export-card";
import { saveImage, savesThroughShareSheet } from "../recap/save-image";
import { WrappedStudio } from "./wrapped-studio";

vi.mock("../recap/export-card", () => ({ renderCard: vi.fn() }));
vi.mock("../recap/save-image", () => ({ saveImage: vi.fn(), savesThroughShareSheet: vi.fn() }));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.mocked(renderCard).mockImplementation((_card, summary) =>
    Promise.resolve(new File(["png"], `${summary.login}.png`)),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function renderStudio(summary: WrappedSummary) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
  });
  const show = (next: WrappedSummary) =>
    act(() =>
      root.render(
        <WrappedStudio onSceneChange={() => undefined} paused scene="earthrise" summary={next} />,
      ),
    );
  show(summary);
  const click = (text: string) =>
    act(async () => {
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent.includes(text))
        ?.click();
      await vi.advanceTimersByTimeAsync(0);
    });

  return { click, container, show };
}

it("never saves the picture prepared for someone else's card", async () => {
  vi.mocked(savesThroughShareSheet).mockReturnValue(true);
  const { click, show } = renderStudio(wrappedFixture({ login: "alice" }));
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(renderCard).toHaveBeenCalledOnce();

  // Ready before the tap: iOS opens its share sheet only right after one.
  await click("Download PNG");
  expect(renderCard).toHaveBeenCalledOnce();
  expect(vi.mocked(saveImage).mock.lastCall?.[0].name).toBe("alice.png");

  // The router reuses the page for another profile.
  show(wrappedFixture({ login: "bob" }));
  await click("Download PNG");
  expect(vi.mocked(saveImage).mock.lastCall?.[0].name).toBe("bob.png");
});

it("prepares nothing where saving is an ordinary download", async () => {
  vi.mocked(savesThroughShareSheet).mockReturnValue(false);
  renderStudio(wrappedFixture());
  await act(() => vi.advanceTimersByTimeAsync(2000));

  expect(renderCard).not.toHaveBeenCalled();
});

it("keeps hidden spend out of the shared message", async () => {
  const share = vi.fn(() => Promise.resolve());
  vi.stubGlobal("navigator", { share });
  const { click } = renderStudio(wrappedFixture());

  await click("Share link");
  expect(share).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: expect.stringContaining("$24.00") }),
  );
  await click("Hide spend");
  await click("Share link");
  expect(share).toHaveBeenLastCalledWith(
    expect.objectContaining({ text: expect.not.stringContaining("$") }),
  );
});
