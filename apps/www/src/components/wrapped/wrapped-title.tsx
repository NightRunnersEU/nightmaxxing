import { TITLE_FILL, TITLE_HEIGHT, TITLE_SHADOW, TITLE_WIDTH } from "./title-paths";

/** "WRAPPED" in ascii.rest's block letters, in the text colour. Sized by its width. */
function WrappedTitle({
  className,
  decorative = false,
}: {
  className?: string;
  /** Hidden from screen readers, where the text beside it already says it. */
  decorative?: boolean;
}) {
  return (
    <svg
      {...(decorative ? { "aria-hidden": true } : { "aria-label": "Wrapped", role: "img" })}
      className={className}
      viewBox={`-0.5 -0.5 ${TITLE_WIDTH + 1} ${TITLE_HEIGHT + 1}`}
    >
      <path d={TITLE_SHADOW} fill="none" opacity="0.55" stroke="currentColor" strokeWidth="0.2" />
      <path d={TITLE_FILL} fill="currentColor" />
    </svg>
  );
}

export { WrappedTitle };
