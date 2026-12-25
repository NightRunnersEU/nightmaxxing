import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { queryKeys } from "../../lib/queries";
import type { WrappedSummary } from "../../lib/wrapped";
import type { SceneId } from "../wrapped/scene-ids";
import { SCENES } from "../wrapped/scenes";
import { prefersReducedMotion, RecapHeader } from "./recap-chrome";

const CLOSE_MS = 180;

// Decorative activity levels while the story's code is still loading.
const GRID_PATTERN = [
  "2024242424141414141",
  "1112223344400011122",
  "4214214204204204203",
  "3401340124012401230",
  "1004321044321043321",
  "0241302413030241302",
  "3333333333333333333",
];
const GRID_BASE = [0.075, 0.12, 0.19, 0.28, 0.43];
const GRID_PEAK = [0.36, 0.71, 0.84, 1, 1];

function LoadingGrid() {
  return (
    <div className="tm-loading-grid" aria-hidden="true">
      {GRID_PATTERN.map((line, row) =>
        Array.from(line, (digit, column) => {
          const level = Number(digit);
          return (
            <span
              key={column}
              style={
                {
                  "--base": GRID_BASE[level],
                  "--peak": GRID_PEAK[level],
                  animationDelay: `${column * 100 + row * 20 - 2400}ms`,
                } as CSSProperties
              }
            />
          );
        }),
      )}
    </div>
  );
}

interface RecapDialogProps {
  onClose: () => void;
  scene: SceneId;
  summary: WrappedSummary;
}

/** The full-screen Wrapped story. Always dark, like the scenes it shows. */
function RecapDialog({ onClose, scene, summary }: RecapDialogProps) {
  // The page already has the figures; only the player's code loads on Play. Keep the same
  // dialog open through loading, retries and playback.
  const story = useQuery({
    queryKey: queryKeys.recapStory,
    queryFn: async () => (await import("./recap-story")).RecapStory,
    staleTime: Infinity,
  });
  const RecapStory = story.data;
  const failed = story.isLoadingError;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const close = () => setClosing(true);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(onClose, prefersReducedMotion() ? 0 : CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing, onClose]);

  const retry = () => {
    dialogRef.current?.focus({ preventScroll: true });
    void story.refetch();
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-label={`${summary.login}’s ${summary.year} Wrapped`}
      data-closing={closing}
      className="wr-dark tm-overlay outline-none"
      style={{ "--accent": SCENES[scene].accent } as CSSProperties}
    >
      <div className="absolute inset-0" aria-hidden="true" onClick={close} />
      <div className="tm-frame">
        {RecapStory ? (
          <RecapStory
            closing={closing}
            dialogRef={dialogRef}
            onClose={close}
            scene={scene}
            summary={summary}
          />
        ) : (
          <div className="tm-stage">
            <div className="tm-chrome">
              <div className="h-5" />
              <RecapHeader login={summary.login} onClose={close} />
            </div>
            <div className="tm-card items-center justify-center gap-5 text-center">
              {failed ? (
                <>
                  <p role="alert" className="text-2xl font-semibold tracking-tight">
                    Couldn’t load this Wrapped.
                  </p>
                  <button className="wr-link" onClick={retry} type="button">
                    [ Try again ]
                  </button>
                </>
              ) : (
                <div role="status" className="flex flex-col items-center gap-6">
                  <LoadingGrid />
                  <p className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
                    {story.isPaused ? "Waiting for a connection…" : "Wrapping the year…"}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

export { RecapDialog };
