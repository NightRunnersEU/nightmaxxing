import { CaretLeft, CaretRight, Pause, Play } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";

import { useCopyToClipboard } from "../../hooks/use-copy-to-clipboard";
import { saveImage, savesThroughShareSheet } from "../recap/save-image";
import {
  WRAPPED_FORMATS,
  wrappedDescription,
  wrappedTitle,
  wrappedUrl,
  type WrappedFormat,
  type WrappedSummary,
} from "../../lib/wrapped";
import type { SceneId } from "./scene-ids";
import { neighborScene, SCENES } from "./scenes";
import { WrappedCard } from "./wrapped-card";

const FORMATS = ["wide", "post", "story"] as const satisfies readonly WrappedFormat[];
/** Wait for the options to settle before preparing a picture ahead of the tap. */
const PREPARE_DELAY_MS = 900;

/**
 * The card with its controls: scene carousel, shape, hide spend, download and
 * share. The PNG is made in the browser from the card on screen.
 */
function WrappedStudio({
  onSceneChange,
  paused,
  scene,
  summary,
}: {
  onSceneChange: (scene: SceneId) => void;
  /** Freeze the scene while something covers the page (the story). */
  paused: boolean;
  scene: SceneId;
  summary: WrappedSummary;
}) {
  const [format, setFormat] = useState<WrappedFormat>("wide");
  const [showSpend, setShowSpend] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [status, setStatus] = useState<"failed" | "idle" | "saving">("idle");
  const boxRef = useRef<HTMLDivElement>(null);
  /** Drawn ahead of the tap, for exactly this card: whose it is matters as much as how it looks. */
  const prepared = useRef<{ file: File; key: string; summary: WrappedSummary } | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const { copiedKey, copy } = useCopyToClipboard();
  const canHideSpend = summary.totalSpendUsd > 0;
  const key = `${format}-${scene}-${showSpend}`;
  const url = wrappedUrl(
    summary.login,
    summary.year,
    scene === summary.persona.scene ? undefined : scene,
  );

  useEffect(() => {
    setReducedMotion(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    // The wide card is unreadably small on a phone.
    if (globalThis.matchMedia?.("(max-width: 640px)").matches) {
      setFormat("post");
    }
  }, []);

  // iOS only opens its share sheet right after a tap, and drawing the picture
  // takes longer than that allows. There, have it ready before the tap.
  useEffect(() => {
    prepared.current = null;
    if (!savesThroughShareSheet()) {
      return undefined;
    }
    let live = true;
    const timer = window.setTimeout(async () => {
      const exporter = await import("../recap/export-card");
      const card = boxRef.current?.querySelector<HTMLElement>("[data-card-format]");
      if (!live || !card) {
        return;
      }
      const file = await exporter.renderCard(card, summary).catch(() => null);
      if (live && file !== null) {
        prepared.current = { file, key, summary };
      }
    }, PREPARE_DELAY_MS);

    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [key, summary]);

  const download = async () => {
    const card = boxRef.current?.querySelector<HTMLElement>("[data-card-format]");
    if (!card || status === "saving") {
      return;
    }
    setStatus("saving");
    try {
      const ready = prepared.current;
      const file =
        ready !== null && ready.key === key && ready.summary === summary
          ? ready.file
          : await (await import("../recap/export-card")).renderCard(card, summary);
      if (file === null) {
        setStatus("failed");
        return;
      }
      await saveImage(file);
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  };

  const share = async () => {
    // Without a share sheet (most desktops) the link is copied instead.
    if (navigator.share === undefined) {
      await copy(url, "link");
      return;
    }
    // Rejects when the sheet is dismissed; there is nothing to report.
    await navigator
      .share({ text: wrappedDescription(summary, showSpend), title: wrappedTitle(summary), url })
      .catch(() => undefined);
  };

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex justify-center" ref={boxRef}>
        <div
          className="w-full border border-border"
          style={{ maxWidth: format === "wide" ? undefined : format === "post" ? 420 : 340 }}
        >
          <WrappedCard
            format={format}
            playing={playing && !paused}
            scene={scene}
            showSpend={showSpend}
            summary={summary}
          />
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-sm">
        <button
          aria-label="Previous scene"
          className="p-2 text-accent"
          onClick={() => onSceneChange(neighborScene(scene, -1))}
          type="button"
        >
          <CaretLeft aria-hidden="true" className="size-4" weight="bold" />
        </button>
        <span aria-live="polite" className="w-36 text-center">
          {SCENES[scene].label}
        </span>
        <button
          aria-label="Next scene"
          className="p-2 text-accent"
          onClick={() => onSceneChange(neighborScene(scene, 1))}
          type="button"
        >
          <CaretRight aria-hidden="true" className="size-4" weight="bold" />
        </button>
        {/* With reduced motion the scene is already still. */}
        {reducedMotion ? null : (
          <button
            aria-label={playing ? "Pause animation" : "Play animation"}
            className="p-2 text-muted-foreground hover:text-foreground"
            onClick={() => setPlaying((on) => !on)}
            type="button"
          >
            {playing ? (
              <Pause aria-hidden="true" className="size-4" weight="fill" />
            ) : (
              <Play aria-hidden="true" className="size-4" weight="fill" />
            )}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <div aria-label="Card size" className="flex gap-2" role="group">
          {FORMATS.map((id) => (
            <button
              aria-pressed={format === id}
              className="wr-btn"
              key={id}
              onClick={() => setFormat(id)}
              type="button"
            >
              {WRAPPED_FORMATS[id].label}
            </button>
          ))}
        </div>
        {canHideSpend ? (
          <button
            aria-pressed={!showSpend}
            className="wr-btn"
            onClick={() => setShowSpend((on) => !on)}
            type="button"
          >
            Hide spend
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          aria-busy={status === "saving"}
          className="wr-btn"
          data-primary="true"
          disabled={status === "saving"}
          onClick={() => void download()}
          type="button"
        >
          [ {status === "saving" ? "Drawing…" : "Download PNG"} ]
        </button>
        <button className="wr-btn" onClick={() => void share()} type="button">
          [ {copiedKey === "link" ? "Link copied" : "Share link"} ]
        </button>
      </div>
      {status === "failed" ? (
        <p className="text-center text-sm" role="alert">
          Couldn’t draw the card. Try again.
        </p>
      ) : null}
      {showSpend ? null : (
        <p className="text-center text-xs text-muted-foreground">
          Hidden in the image only: the page and its link preview still show spend.
        </p>
      )}
    </div>
  );
}

export { WrappedStudio };
