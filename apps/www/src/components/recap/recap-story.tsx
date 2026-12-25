import {
  ArrowCounterClockwise,
  CaretLeft,
  CaretRight,
  CircleNotch,
  DownloadSimple,
  Pause,
  Play,
} from "@phosphor-icons/react/ssr";
import type { CSSProperties, HTMLAttributes, PointerEvent, ReactNode, RefObject } from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  formatInteger,
  formatMonthDay,
  formatTokens,
  formatUsd,
  percentOf,
} from "../../lib/format";
import { getIdenticonGrid, MONTHS_LONG } from "../../lib/recap";
import { wholePercent, type WrappedSummary } from "../../lib/wrapped";
import { AGENT_ICONS } from "../../routes/(home)/-components/agent-icons";
import { AsciiScene } from "../wrapped/ascii-scene";
import type { SceneId } from "../wrapped/scene-ids";
import { SCENES } from "../wrapped/scenes";
import { WrappedCard } from "../wrapped/wrapped-card";
import { WrappedTitle } from "../wrapped/wrapped-title";
import { StreakCalendar, TokenCurve } from "./recap-charts";
import { prefersReducedMotion, RecapHeader } from "./recap-chrome";
import { RecapDailyChart } from "./recap-daily-chart";
import { saveImage } from "./save-image";

/**
 * The Wrapped story: upstream's Recap player (progress bars, tap, hold, keys,
 * save) with Nightmaxxing's slides. A Wrapped is a public page, so the copy
 * names @login and the year instead of "you" and "this year": it has to read
 * right for visitors, for past years and in a saved image.
 */

type CardId =
  | "agents"
  | "cache"
  | "cadence"
  | "dailyPulse"
  | "intro"
  | "models"
  | "peakMonth"
  | "persona"
  | "spend"
  | "timeline"
  | "total"
  | "yourCard";

interface CardSpec {
  id: CardId;
  label: string;
  ms: number;
}

const ALL_CARDS: readonly CardSpec[] = [
  { id: "intro", label: "Intro", ms: 5400 },
  { id: "total", label: "Total tokens", ms: 6800 },
  { id: "spend", label: "Total spend", ms: 6800 },
  { id: "peakMonth", label: "Biggest month", ms: 6800 },
  { id: "dailyPulse", label: "Most expensive days", ms: 7200 },
  { id: "models", label: "Top models", ms: 6800 },
  { id: "timeline", label: "Monthly leaders", ms: 8100 },
  { id: "agents", label: "Coding agents", ms: 6600 },
  { id: "cadence", label: "Longest streak", ms: 6800 },
  { id: "cache", label: "Cache", ms: 7200 },
  { id: "persona", label: "Persona", ms: 6800 },
  { id: "yourCard", label: "Year in review", ms: 0 },
];

/** Slides with room for a scene. Chart-heavy ones stay plain so they stay readable. */
const SLIDE_SCENES: Partial<Record<CardId, SceneId>> = {
  cache: "deep-reef",
  cadence: "desert-night",
  spend: "marine-drive",
  total: "tokyo-rain",
};
/** Shown where a slide's own scene already opened the story. */
const ALTERNATE_SCENE: SceneId = "earthrise";

const MONTHS_SHORT = MONTHS_LONG.map((month) => month.slice(0, 3));
const HOLD_MS = 220;
const EXIT_MS = 180;

/** The scene and accent of a slide; slides without a scene keep the opening one's accent. */
function slideLook(id: CardId, opening: SceneId): { accent: string; scene: SceneId | null } {
  const own = SLIDE_SCENES[id];
  const scene =
    id === "intro" || id === "persona" || id === "yourCard"
      ? opening
      : own === opening
        ? ALTERNATE_SCENE
        : (own ?? null);

  return { accent: SCENES[scene ?? opening].accent, scene };
}

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

function CountUp({
  className = "",
  delay = 160,
  duration = 920,
  format = formatInteger,
  suffix = "",
  value,
}: {
  className?: string;
  delay?: number;
  duration?: number;
  format?: (value: number) => string;
  suffix?: string;
  value: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  const fmt = useCallback((num: number) => `${format(Math.floor(num))}${suffix}`, [format, suffix]);

  const finalText = fmt(value);

  useEffect(() => {
    const node = ref.current;
    if (node === null) {
      return undefined;
    }
    const reduce = prefersReducedMotion();
    if (reduce || value <= 0) {
      node.textContent = finalText;
      return undefined;
    }

    node.textContent = fmt(0);
    let raf = 0;
    let start = 0;
    const timer = window.setTimeout(() => {
      const tick = (now: number) => {
        if (start === 0) {
          start = now;
        }
        const progress = Math.min(1, (now - start) / duration);
        node.textContent = progress < 1 ? fmt(value * easeOutCubic(progress)) : finalText;
        if (progress < 1) {
          raf = window.requestAnimationFrame(tick);
        }
      };
      raf = window.requestAnimationFrame(tick);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [delay, duration, finalText, fmt, value]);

  return (
    <span
      data-count={finalText}
      className={`tabular-nums ${className}`}
      style={{ display: "inline-grid", whiteSpace: "nowrap" }}
    >
      <span className="sr-only">{finalText}</span>
      <span aria-hidden="true" style={{ gridArea: "1 / 1", visibility: "hidden" }}>
        {finalText}
      </span>
      <span ref={ref} aria-hidden="true" style={{ gridArea: "1 / 1" }}>
        {finalText}
      </span>
    </span>
  );
}

function In({
  children,
  className = "",
  i = 0,
  style,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { i?: number }) {
  return (
    <div className={`tm-in ${className}`} style={{ "--i": i, ...style } as CSSProperties} {...rest}>
      {children}
    </div>
  );
}

/**
 * A slide's frame: an optional scene behind the headline, the headline, and
 * its data below (portrait) or beside it (landscape).
 */
function Slide({
  children,
  detail,
  eyebrow,
  playing,
  scene,
  title,
}: {
  children?: ReactNode;
  detail?: ReactNode;
  eyebrow: string;
  playing: boolean;
  scene: SceneId | null;
  title: ReactNode;
}) {
  return (
    <div className="wr-slide" data-art={scene !== null} data-data={children !== undefined}>
      {scene === null ? null : (
        <AsciiScene className="wr-slide-art" fade playing={playing} scene={scene} />
      )}
      <div className="wr-slide-text">
        <In i={0} className="wr-eyebrow">
          {eyebrow}
        </In>
        <In i={1}>
          <h2 className="tm-story-line">{title}</h2>
        </In>
        {detail ? (
          <In i={2} className="tm-story-detail">
            {detail}
          </In>
        ) : null}
      </div>
      {children === undefined ? null : <div className="wr-slide-data">{children}</div>}
    </div>
  );
}

interface SlideProps {
  playing: boolean;
  scene: SceneId | null;
  summary: WrappedSummary;
}

/** "in 2026", or "in 2026 so far" while the year is running. */
function inYear({ open, year }: WrappedSummary): string {
  return open ? `in ${year} so far` : `in ${year}`;
}

function plural(count: number, noun: string): string {
  return `${formatInteger(count)}\u00a0${noun}${count === 1 ? "" : "s"}`;
}

function IntroCard({ playing, scene, summary }: SlideProps) {
  const { activeDays, agents, avatarUrl, login, modelCount, year } = summary;
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);

  return (
    <Slide
      detail={
        activeDays === 0
          ? `No usage recorded for ${year}.`
          : `${plural(activeDays, "active day")}, ${plural(modelCount, "model")} and ${plural(agents.length, "coding agent")}.`
      }
      eyebrow={`Year in review / ${year}`}
      playing={playing}
      scene={scene}
      title={
        <>
          <WrappedTitle className="wr-intro-title" />
          <span className="wr-intro-who">
            {avatarUrl && avatarUrl !== failedAvatar ? (
              <img
                alt=""
                data-avatar=""
                draggable={false}
                height={40}
                onError={() => setFailedAvatar(avatarUrl)}
                src={avatarUrl}
                width={40}
              />
            ) : (
              <svg aria-hidden="true" className="fill-recap-accent" viewBox="0 0 5 5">
                {getIdenticonGrid(login).map((row, y) =>
                  row.map((filled, x) =>
                    filled ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null,
                  ),
                )}
              </svg>
            )}
            <strong className="wrap-anywhere">@{login}</strong>
          </span>
        </>
      }
    />
  );
}

function TotalCard({ playing, scene, summary }: SlideProps) {
  // The curve spans the recorded days, not the calendar year.
  const first = summary.dailySeries[0]?.date ?? "";
  const last = summary.dailySeries.at(-1)?.date ?? "";
  const showsCurve = first !== last && summary.totalTokens > 0;

  return (
    <Slide
      detail={
        summary.halfwayDate !== null && summary.activeDays > 1 ? (
          <>
            Half of them were used by <strong>{formatMonthDay(summary.halfwayDate)}</strong>.
          </>
        ) : undefined
      }
      eyebrow="Total tokens"
      playing={playing}
      scene={scene}
      title={
        <>
          @{summary.login} used{" "}
          <strong>
            <CountUp value={summary.totalTokens} format={formatTokens} duration={1050} />{" "}
            {summary.totalTokens === 1 ? "token" : "tokens"}
          </strong>{" "}
          {inYear(summary)}.
        </>
      }
    >
      {showsCurve ? (
        <In i={3} className="wr-panel p-4">
          <p className="wr-panel-title">
            Running total{" "}
            <small>
              {formatMonthDay(first)} – {formatMonthDay(last)}
            </small>
          </p>
          <TokenCurve summary={summary} />
        </In>
      ) : undefined}
    </Slide>
  );
}

function SpendCard({ playing, scene, summary }: SlideProps) {
  const heroText = formatUsd(summary.totalSpendUsd);
  const stats = [
    ...(summary.rank === null
      ? []
      : [{ label: "Spend rank", value: `#${formatInteger(summary.rank)}` }]),
    ...(summary.activeDays > 1
      ? [
          {
            label: "Per active day",
            value: formatUsd(summary.totalSpendUsd / summary.activeDays),
          },
        ]
      : []),
    ...(summary.totalTokens > 0
      ? [
          {
            label: "Per 1M tokens",
            value: formatUsd((summary.totalSpendUsd * 1e6) / summary.totalTokens),
          },
        ]
      : []),
  ];

  return (
    <Slide
      detail="What this usage would cost at API prices, not what was actually paid."
      eyebrow={`API-equivalent spend ${inYear(summary)}`}
      playing={playing}
      scene={scene}
      title={
        <strong className="tm-spend" style={{ "--digits": heroText.length } as CSSProperties}>
          {summary.totalSpendUsd < 100 || summary.totalSpendUsd >= 1e6 ? (
            heroText
          ) : (
            <CountUp duration={950} value={Math.round(summary.totalSpendUsd)} format={formatUsd} />
          )}
        </strong>
      }
    >
      <In i={3} className="wr-panel">
        <dl className="grid auto-cols-fr grid-flow-col divide-x divide-border">
          {stats.map((stat) => (
            <div className="flex flex-col justify-between gap-1.5 px-3 py-4" key={stat.label}>
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
              <dd className="text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </In>
    </Slide>
  );
}

/** Led by spend, which is what the story is about; by tokens when nothing was priced. */
function PeakMonthCard({ playing, scene, summary }: SlideProps) {
  const { monthlySpend, monthlyTokens, peakSpendMonths, totalSpendUsd, totalTokens } = summary;
  const bySpend = totalSpendUsd > 0;
  const values = bySpend ? monthlySpend : monthlyTokens;
  const format = bySpend ? formatUsd : formatTokens;
  const peak = Math.max(...values);
  const peakMonth = values.indexOf(peak);
  const tokenPeakMonth = monthlyTokens.indexOf(Math.max(...monthlyTokens));
  const tied = bySpend && peakSpendMonths.length > 1;
  const share = Number(percentOf(peak, bySpend ? totalSpendUsd : totalTokens).toFixed(1));
  const first = values.findIndex(Boolean);
  const last = values.findLastIndex(Boolean);
  const compact = last - first < 6;
  const start = compact ? first : 0;
  const months = compact ? values.slice(first, last + 1) : values;

  return (
    <Slide
      detail={
        <>
          {tied ? "Each took" : "It took"} <strong>{share === 100 ? "over 99" : share}%</strong> of
          the year’s {bySpend ? "spend" : "tokens"}.
          {bySpend && !tied && tokenPeakMonth !== peakMonth ? (
            <>
              {" "}
              The most tokens came in <strong>{MONTHS_LONG[tokenPeakMonth]}</strong>.
            </>
          ) : null}
        </>
      }
      eyebrow="Biggest month"
      playing={playing}
      scene={scene}
      title={
        tied ? (
          <>
            <strong>{peakSpendMonths.length} months</strong> tied for the highest spend.
          </>
        ) : (
          <>
            {bySpend ? "Spending" : "Usage"} peaked in <strong>{MONTHS_LONG[peakMonth]}.</strong>
          </>
        )
      }
    >
      <dl
        className={`grid gap-1.5 ${months.length === 2 || months.length === 4 ? "grid-cols-2" : "grid-cols-3"}`}
      >
        {months.map((value, index) => {
          const isPeak = value === peak;
          return (
            <In
              className={`relative isolate border px-2.5 py-3 sm:px-4 ${isPeak ? "border-accent bg-accent text-accent-foreground" : "border-border"}`}
              i={index + 2}
              key={index}
            >
              {isPeak ? null : (
                <span
                  aria-hidden
                  className="absolute inset-0 -z-10 bg-accent"
                  style={{ opacity: (value / peak) * 0.3 }}
                />
              )}
              <dt className="text-xs font-semibold">{MONTHS_SHORT[start + index]}</dt>
              <dd className="mt-1 text-sm font-semibold tracking-tight tabular-nums sm:text-lg">
                {value > 0 ? format(value) : "—"}
              </dd>
            </In>
          );
        })}
      </dl>
    </Slide>
  );
}

function DailyPulseCard({ playing, scene, summary }: SlideProps) {
  const days = summary.topSpendDays;
  const peak = days[0];
  if (peak === undefined) {
    return null;
  }
  const ratio = (peak.totalUsd * summary.activeDays) / summary.totalSpendUsd;

  return (
    <Slide
      eyebrow="Most expensive days"
      playing={playing}
      scene={scene}
      title={
        ratio >= 1.05 ? (
          <>
            The most expensive day cost <strong>{Number(ratio.toFixed(1))}×</strong> the daily
            average.
          </>
        ) : (
          <>
            These were the <strong>most expensive days.</strong>
          </>
        )
      }
    >
      <RecapDailyChart days={days} />
    </Slide>
  );
}

function ModelsCard({ playing, scene, summary }: SlideProps) {
  const bySpend = summary.totalSpendUsd > 0;
  const models = (bySpend ? summary.models : summary.modelsByTokens).slice(0, 5);
  const top = models[0];
  if (top === undefined) {
    return null;
  }

  return (
    <Slide
      detail={
        summary.modelCount > models.length ? (
          <>
            The top five made up{" "}
            <strong>
              {Number(models.reduce((sum, model) => sum + model.sharePct, 0).toFixed(1))}%
            </strong>{" "}
            of the {bySpend ? "spend" : "tokens"}.
          </>
        ) : (
          `Here’s how the ${bySpend ? "spend" : "tokens"} split between them.`
        )
      }
      eyebrow={`Top models by ${bySpend ? "spend" : "tokens"}`}
      playing={playing}
      scene={scene}
      title={
        <>
          @{summary.login} used <strong>{plural(summary.modelCount, "model")}</strong>{" "}
          {inYear(summary)}.
        </>
      }
    >
      <ol className="wr-panel divide-y divide-border px-4">
        {models.map((model, index) => (
          <In i={2 + index} key={model.model} className="tm-model py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-baseline gap-3">
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  0{index + 1}
                </span>
                <span className="truncate text-sm font-semibold sm:text-base" title={model.model}>
                  {model.model}
                </span>
              </span>
              <span className="flex shrink-0 items-baseline gap-3 text-sm tabular-nums">
                <span className="text-muted-foreground">
                  {bySpend ? formatUsd(model.spendUsd) : formatTokens(model.totalTokens)}
                </span>
                <span className="w-13 text-right font-semibold">{model.sharePct.toFixed(1)}%</span>
              </span>
            </div>
            <Blocks
              color={model.color}
              i={2 + index}
              share={percentOf(model.sharePct, top.sharePct)}
            />
          </In>
        ))}
      </ol>
    </Slide>
  );
}

/** A terminal-style bar: `share` percent of the row in `color`, the rest dim. */
function Blocks({ color, i, share }: { color?: string; i: number; share: number }) {
  return (
    <div aria-hidden="true" className="wr-blocks mt-2 h-1.5 w-full bg-border">
      <span
        className="tm-grow-x block h-full bg-accent"
        style={{ "--i": i, backgroundColor: color, width: `${share}%` } as CSSProperties}
      />
    </div>
  );
}

function ModelTimelineCard({ playing, scene, summary }: SlideProps) {
  const runs = summary.modelRuns;
  const changes = summary.topModelChanges;
  const longest = runs.reduce((best, run) =>
    run.to - run.from > best.to - best.from ? run : best,
  );
  const length = longest.to - longest.from + 1;

  return (
    <Slide
      detail={
        length > 1 ? (
          <>
            <strong className="wrap-anywhere">{longest.model}</strong> led by tokens for {length}{" "}
            months straight.
          </>
        ) : (
          "No model led by tokens two months in a row."
        )
      }
      eyebrow="Monthly leaders"
      playing={playing}
      scene={scene}
      title={
        <>
          The top model changed <strong>{changes === 1 ? "once" : `${changes}\u00a0times`}</strong>{" "}
          {inYear(summary)}.
        </>
      }
    >
      <ol className="wr-panel divide-y divide-border px-4">
        {runs.map(({ color, from, model, to }, index) => (
          <In
            className="tm-leader grid grid-cols-[4.6rem_minmax(0,1fr)_28%] items-center gap-2 py-2 text-xs sm:text-sm"
            i={index + 2}
            key={from}
          >
            <span className="text-muted-foreground">
              {MONTHS_SHORT[from]}
              {to !== from ? `–${MONTHS_SHORT[to]}` : ""}
            </span>
            <span className="truncate font-semibold" title={model}>
              {model}
            </span>
            <span aria-hidden className="grid grid-cols-12 gap-0.5">
              {MONTHS_SHORT.map((month, at) => (
                <span
                  className="h-3 bg-border"
                  key={month}
                  style={at >= from && at <= to ? { backgroundColor: color } : undefined}
                />
              ))}
            </span>
          </In>
        ))}
      </ol>
    </Slide>
  );
}

function AgentsCard({ playing, scene, summary }: SlideProps) {
  const maxShare = Math.max(...summary.agents.map((agent) => agent.sharePct), 1);

  return (
    <Slide
      detail={
        summary.multiAgentDays > 0 ? (
          <>
            More than one of them ran on <strong>{plural(summary.multiAgentDays, "day")}</strong>.
          </>
        ) : undefined
      }
      eyebrow="Coding agents by tokens"
      playing={playing}
      scene={scene}
      title={
        <>
          @{summary.login} split the work across{" "}
          <strong>
            <CountUp value={summary.agents.length} />
            &nbsp;coding agents.
          </strong>
        </>
      }
    >
      <ol className="wr-panel divide-y divide-border px-4">
        {summary.agents.slice(0, 6).map((agent, index) => {
          const Icon = Object.hasOwn(AGENT_ICONS, agent.source)
            ? AGENT_ICONS[agent.source as keyof typeof AGENT_ICONS]
            : undefined;
          return (
            <In i={3 + index} key={agent.source} className="tm-agent py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-3">
                  {Icon === undefined ? null : <Icon />}
                  <span className="truncate text-sm font-semibold">{agent.label}</span>
                </span>
                <span className="flex shrink-0 items-baseline gap-3 text-sm tabular-nums">
                  <span className="text-muted-foreground">
                    {agent.sharePct > 0 && agent.sharePct < 0.1
                      ? "<0.1"
                      : Number(agent.sharePct.toFixed(1))}
                    %
                  </span>
                  <span className="font-semibold">{formatTokens(agent.totalTokens)}</span>
                </span>
              </div>
              <Blocks i={4 + index} share={(agent.sharePct / maxShare) * 100} />
            </In>
          );
        })}
      </ol>
    </Slide>
  );
}

function CadenceCard({ playing, scene, summary }: SlideProps) {
  const { streak } = summary;
  if (streak === null) {
    return null;
  }
  const share = percentOf(streak.tokens, summary.totalTokens);
  const shareText =
    streak.days === summary.activeDays
      ? "all"
      : `${share < 1 ? "less than 1" : share > 99 ? "over 99" : Math.round(share)}%`;

  return (
    <Slide
      detail={
        <>
          From {formatMonthDay(streak.start)} to {formatMonthDay(streak.end)}, with{" "}
          <strong>{shareText}</strong> of the year’s tokens.
        </>
      }
      eyebrow="Longest streak"
      playing={playing}
      scene={scene}
      title={
        <>
          The longest streak lasted{" "}
          <strong>
            <CountUp value={streak.days} suffix=" days" duration={850} />.
          </strong>
        </>
      }
    >
      <In i={3} className="wr-panel p-4">
        <p className="wr-panel-title">
          Activity <small>{summary.year}</small>
        </p>
        <StreakCalendar summary={summary} />
      </In>
    </Slide>
  );
}

function CacheCard({ playing, scene, summary }: SlideProps) {
  const { cacheHitRate, tokenKinds } = summary;
  if (cacheHitRate === null) {
    return null;
  }
  const kinds = [
    { label: "Cache reads", tokens: tokenKinds.cacheRead },
    { label: "Cache writes", tokens: tokenKinds.cacheWrite },
    { label: "Fresh input", tokens: tokenKinds.input },
    { label: "Output", tokens: tokenKinds.output },
  ];
  const total = kinds.reduce((sum, kind) => sum + kind.tokens, 0);

  return (
    <Slide
      detail="Cached prompts cost a fraction of fresh ones."
      eyebrow="Cache hit rate"
      playing={playing}
      scene={scene}
      title={
        <>
          <strong>{wholePercent(cacheHitRate)}</strong> of prompt tokens came straight from cache.
        </>
      }
    >
      <ol className="wr-panel divide-y divide-border px-4">
        {kinds.map(({ label, tokens }, index) => {
          const share = percentOf(tokens, total);
          return (
            <In className="py-2.5" i={3 + index} key={label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold">{label}</span>
                <span className="flex gap-3 tabular-nums">
                  <span className="text-muted-foreground">
                    {share > 0 && share < 0.1 ? "<0.1" : share.toFixed(1)}%
                  </span>
                  <span className="font-semibold">{formatTokens(tokens)}</span>
                </span>
              </div>
              <Blocks i={4 + index} share={share} />
            </In>
          );
        })}
      </ol>
    </Slide>
  );
}

function PersonaCard({ playing, scene, summary }: SlideProps) {
  const { login, persona, year } = summary;

  return (
    <Slide
      detail={
        <>
          @{login} {persona.detail}
        </>
      }
      eyebrow={`${year} persona`}
      playing={playing}
      scene={scene}
      title={<strong className="wr-persona">{persona.name}</strong>}
    />
  );
}

/** The shareable card itself, in the shape that fits the screen. */
function FinalCard({
  onCustomize,
  playing,
  scene,
  summary,
}: SlideProps & { onCustomize: () => void }) {
  const [landscape] = useState(
    () => globalThis.matchMedia?.("(orientation: landscape) and (min-width: 720px)").matches,
  );

  return (
    <div className="wr-final" data-landscape={landscape}>
      <In i={0}>
        <WrappedCard
          format={landscape ? "wide" : "post"}
          playing={playing}
          scene={scene ?? summary.persona.scene}
          summary={summary}
        />
      </In>
      <In i={3} className="text-center">
        <button className="wr-link" data-interactive="" onClick={onCustomize} type="button">
          [ Customize, download or share this card ]
        </button>
      </In>
    </div>
  );
}

interface RecapStoryProps {
  closing: boolean;
  dialogRef: RefObject<HTMLDialogElement | null>;
  onClose: () => void;
  /** The scene the story opens and ends with. */
  scene: SceneId;
  summary: WrappedSummary;
}

function RecapStory({ closing, dialogRef, onClose, scene: opening, summary }: RecapStoryProps) {
  const { login } = summary;

  const cards = useMemo(() => {
    if (summary.activeDays === 0) {
      return [ALL_CARDS[0]!];
    }
    return ALL_CARDS.filter(({ id }) => {
      switch (id) {
        case "agents":
          return summary.agents.length > 1;
        case "cache":
          return summary.cacheHitRate !== null && summary.tokenKinds.cacheRead > 0;
        case "cadence":
          return summary.longestStreakDays > 1;
        case "dailyPulse":
          return summary.topSpendDays.length > 1;
        case "models":
          return summary.modelCount > 1;
        case "peakMonth":
          // The slide compares months of what it is led by.
          return (
            (summary.totalSpendUsd > 0 ? summary.monthlySpend : summary.monthlyTokens).filter(
              Boolean,
            ).length > 1
          );
        case "persona":
          return summary.persona.id !== "builder";
        case "spend":
          return summary.totalSpendUsd > 0;
        case "timeline":
          return summary.topModelChanges > 0;
        default:
          return true;
      }
    });
  }, [summary]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [held, setHeld] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const [leaving, setLeaving] = useState<{ id: CardId; key: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const slideRef = useRef<HTMLElement>(null);
  const shownRef = useRef<{ id: CardId; key: string } | null>(null);
  const pressRef = useRef({ at: 0, timer: 0, x: 0, y: 0 });

  const safeIndex = Math.min(index, cards.length - 1);
  const card = cards[safeIndex] ?? ALL_CARDS[0]!;
  const isLast = card.id === "yourCard";
  const playable = cards.length > 1;
  const effectivelyPaused = paused || held || saving || !playable || isLast || closing;
  const activeKey = `${login}-${card.id}-${safeIndex}-${replayKey}`;

  useEffect(() => () => window.clearTimeout(pressRef.current.timer), []);

  useEffect(() => {
    // Moving on with the keyboard while holding a card must not pause its successor.
    window.clearTimeout(pressRef.current.timer);
    pressRef.current.at = 0;
    setHeld(false);
    const prev = shownRef.current;
    shownRef.current = { id: card.id, key: activeKey };
    if (prev !== null && prev.key !== activeKey && !prefersReducedMotion()) {
      setLeaving(prev);
      const timer = window.setTimeout(() => setLeaving(null), EXIT_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [activeKey, card.id]);

  useLayoutEffect(() => {
    // Replay and slide changes can remove or disable the focused control.
    const dialog = dialogRef.current;
    const focused = document.activeElement;
    if (dialog && (!dialog.contains(focused) || focused?.closest(":disabled, [inert]"))) {
      dialog.focus({ preventScroll: true });
    }

    setSaveFailed(false);
  }, [activeKey, dialogRef]);

  const save = async () => {
    const slide = slideRef.current;
    if (!slide || saving) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const { renderSlide } = await import("./export-card");
      const file = await renderSlide(slide, summary);
      if (slideRef.current !== slide) return;
      if (file) await saveImage(file);
      else setSaveFailed(true);
    } catch {
      if (slideRef.current === slide) setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setPaused(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const go = useCallback(
    (delta: number) => {
      setIndex((curr) => Math.max(0, Math.min(cards.length - 1, curr + delta)));
    },
    [cards.length],
  );

  const replay = useCallback(() => {
    setIndex(0);
    setPaused(prefersReducedMotion());
    setReplayKey((key) => key + 1);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current!;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(-1);
      } else if (event.key === " ") {
        const tag = (event.target as HTMLElement).tagName;
        if (tag !== "BUTTON" && tag !== "A") {
          event.preventDefault();
          setPaused((prev) => !prev);
        }
      } else if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        replay();
      }
    };
    dialog.addEventListener("keydown", onKeyDown);
    return () => dialog.removeEventListener("keydown", onKeyDown);
  }, [dialogRef, go, replay]);

  const onTapDown = (event: PointerEvent) => {
    if (
      !playable ||
      isLast ||
      event.button !== 0 ||
      !event.isPrimary ||
      (event.target instanceof Element && event.target.closest("[data-interactive],button,a"))
    ) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    pressRef.current = {
      at: Date.now(),
      timer: window.setTimeout(() => setHeld(true), HOLD_MS),
      x: event.clientX,
      y: event.clientY,
    };
  };

  const onTapUp = (event: PointerEvent) => {
    if (!event.isPrimary || !pressRef.current.at) return;
    const box = event.currentTarget.getBoundingClientRect();
    const delta = event.clientX < box.left + box.width * 0.28 ? -1 : 1;
    window.clearTimeout(pressRef.current.timer);
    const { at, x, y } = pressRef.current;
    pressRef.current.at = 0;
    const wasHold = Date.now() - at >= HOLD_MS;
    setHeld(false);
    if (!wasHold && Math.hypot(event.clientX - x, event.clientY - y) < 14) {
      go(delta);
    }
  };

  const onTapCancel = () => {
    pressRef.current.at = 0;
    window.clearTimeout(pressRef.current.timer);
    setHeld(false);
  };

  const renderCardBody = (id: CardId, active: boolean) => {
    // A held or paused story freezes its scene too; the last slide keeps moving.
    const props = {
      playing: active && !closing && !saving && !held && !paused,
      scene: slideLook(id, opening).scene,
      summary,
    };
    switch (id) {
      case "intro":
        return <IntroCard {...props} />;
      case "total":
        return <TotalCard {...props} />;
      case "spend":
        return <SpendCard {...props} />;
      case "peakMonth":
        return <PeakMonthCard {...props} />;
      case "dailyPulse":
        return <DailyPulseCard {...props} />;
      case "models":
        return <ModelsCard {...props} />;
      case "timeline":
        return <ModelTimelineCard {...props} />;
      case "agents":
        return <AgentsCard {...props} />;
      case "cadence":
        return <CadenceCard {...props} />;
      case "cache":
        return <CacheCard {...props} />;
      case "persona":
        return <PersonaCard {...props} />;
      case "yourCard":
        return <FinalCard {...props} onCustomize={onClose} />;
    }
  };

  const entries = [
    ...(leaving !== null && leaving.key !== activeKey ? [{ ...leaving, active: false }] : []),
    { active: true, id: card.id, key: activeKey },
  ];

  return (
    <>
      <div
        className="tm-stage"
        style={
          {
            "--accent": slideLook(card.id, opening).accent,
            "--tm-card-ms": `${card.ms || 6500}ms`,
          } as CSSProperties
        }
      >
        <div className="tm-chrome">
          <span className="sr-only" aria-live="polite">
            {card.label}, slide {safeIndex + 1} of {cards.length}
          </span>
          <div className="tm-progress" role="group" aria-label="Recap slides">
            {cards.map((spec, idx) => {
              const state =
                idx < safeIndex || (isLast && idx === safeIndex)
                  ? "done"
                  : idx === safeIndex
                    ? "active"
                    : "todo";
              return (
                <button
                  key={`${spec.id}-${replayKey}`}
                  type="button"
                  aria-current={idx === safeIndex ? "step" : undefined}
                  aria-label={`${idx + 1}. ${spec.label}`}
                  onClick={() => setIndex(idx)}
                  className="tm-progress-seg"
                  data-state={state}
                  data-paused={effectivelyPaused ? "true" : "false"}
                >
                  <span
                    key={idx === safeIndex ? activeKey : "idle"}
                    className="tm-progress-fill"
                    onAnimationEnd={
                      idx === safeIndex && !effectivelyPaused ? () => go(1) : undefined
                    }
                  />
                </button>
              );
            })}
          </div>

          <RecapHeader login={login} onClose={onClose}>
            {playable && (
              <button
                type="button"
                onClick={save}
                disabled={saving}
                aria-label={`Save ${card.label} as PNG`}
                aria-busy={saving}
                className="tm-btn-press flex size-9 items-center justify-center text-foreground/75 hover:bg-foreground/10 hover:text-foreground"
              >
                {saving ? (
                  <CircleNotch
                    className="size-4 motion-safe:animate-spin"
                    weight="bold"
                    aria-hidden
                  />
                ) : (
                  <DownloadSimple className="size-[18px]" weight="bold" aria-hidden />
                )}
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={replay}
                aria-label="Replay"
                className="tm-btn-press flex size-9 items-center justify-center text-foreground/75 hover:bg-foreground/10 hover:text-foreground"
              >
                <ArrowCounterClockwise className="size-4" weight="bold" aria-hidden />
              </button>
            ) : playable ? (
              <button
                type="button"
                onClick={() => setPaused((prev) => !prev)}
                aria-label={paused ? "Resume story" : "Pause story"}
                aria-keyshortcuts="Space"
                className="tm-btn-press flex size-9 items-center justify-center text-foreground/75 hover:bg-foreground/10 hover:text-foreground"
              >
                {paused ? (
                  <Play className="size-4" weight="fill" aria-hidden="true" />
                ) : (
                  <Pause className="size-4" weight="fill" aria-hidden="true" />
                )}
              </button>
            ) : null}
          </RecapHeader>
        </div>

        {saveFailed && (
          <p
            role="alert"
            className="absolute inset-x-0 bottom-3 z-10 bg-background p-2 text-center text-sm"
          >
            Couldn’t save this slide. Try again.
          </p>
        )}
        {entries.map((entry) => (
          <section
            key={entry.key}
            ref={entry.active ? slideRef : undefined}
            className="tm-card"
            inert={!entry.active}
            onPointerDown={onTapDown}
            onPointerUp={onTapUp}
            onPointerCancel={onTapCancel}
            onLostPointerCapture={onTapCancel}
            data-card={entry.id}
            style={{ "--accent": slideLook(entry.id, opening).accent } as CSSProperties}
            data-leaving={entry.active ? undefined : "true"}
            aria-hidden={entry.active ? undefined : "true"}
          >
            {renderCardBody(entry.id, entry.active)}
          </section>
        ))}
      </div>

      <button
        type="button"
        className="tm-side-nav tm-side-prev"
        onClick={() => go(-1)}
        disabled={safeIndex === 0}
        aria-label="Previous slide"
      >
        <CaretLeft className="size-5" weight="bold" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="tm-side-nav tm-side-next"
        onClick={() => go(1)}
        disabled={isLast || !playable}
        aria-label="Next slide"
      >
        <CaretRight className="size-5" weight="bold" aria-hidden="true" />
      </button>
    </>
  );
}

export { RecapStory };
export type { RecapStoryProps };
