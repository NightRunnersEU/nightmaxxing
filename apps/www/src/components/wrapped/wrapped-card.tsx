import type { CSSProperties, ReactNode } from "react";

import { enumerateDays, weekdayMondayFirst } from "../../lib/dates";
import { formatTokens } from "../../lib/format";
import { MONTHS_LONG } from "../../lib/recap";
import { SITE_NAME } from "../../lib/site";
import {
  activityLevel,
  wrappedMetrics,
  type WrappedFormat,
  type WrappedSummary,
} from "../../lib/wrapped";
import { AGENT_ICONS } from "../../routes/(home)/-components/agent-icons";
import { AsciiScene } from "./ascii-scene";
import type { SceneId } from "./scene-ids";
import { SCENES } from "./scenes";
import { WrappedTitle } from "./wrapped-title";

/**
 * The year on one card, in three shapes. It is the same component on the
 * page, in the story's last slide, in exported PNGs and in the link preview,
 * so it renders complete without JavaScript and sizes everything in `--u`,
 * one pixel of the exported image (see styles.css).
 */

const SHORT_MONTHS = MONTHS_LONG.map((month) => month.slice(0, 3));
/** Dot size per activity level, in heatmap cells. */
const LEVEL_SIZE = [0.22, 0.5, 0.66, 0.8, 0.9] as const;
const LEVEL_OPACITY = [0.35, 0.45, 0.65, 0.85, 1] as const;

interface WrappedCardProps {
  format: WrappedFormat;
  /** Animate the scene; a paused or exported card shows a still frame. */
  playing?: boolean;
  scene: SceneId;
  showSpend?: boolean;
  summary: WrappedSummary;
}

function WrappedCard({
  format,
  playing = false,
  scene,
  showSpend = true,
  summary,
}: WrappedCardProps) {
  const { login, open, persona, year } = summary;
  const models = (showSpend ? summary.models : summary.modelsByTokens).slice(0, 3);
  const ranksBySpend = showSpend && summary.totalSpendUsd > 0;

  return (
    <div className="wr-card-box">
      <article
        aria-label={`${login}'s ${year} Wrapped card`}
        className="wr-dark wr-card"
        data-card-format={format}
        data-format={format}
        style={{ "--accent": SCENES[scene].accent } as CSSProperties}
      >
        <div className="wr-card-art">
          <AsciiScene fade playing={playing} scene={scene} />
          <header className="wr-card-head">
            <span>
              <span style={{ color: "var(--accent)" }}>&gt;_</span> {SITE_NAME}
            </span>
            <span>{year}</span>
          </header>
          <div className="wr-card-identity">
            <WrappedTitle className="wr-card-title" />
            <p className="wr-card-who">
              <span>@{login}</span>
              <span style={{ color: "var(--foreground)" }}>{persona.name}</span>
            </p>
          </div>
          <dl className="wr-panel wr-card-metrics">
            {wrappedMetrics(summary, showSpend).map(({ label, value }) => (
              <div key={label}>
                <dt className="wr-card-label">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="wr-card-data">
          <CardPanel note={open ? "so far" : `Jan – Dec`} title="Activity">
            <ActivityGrid summary={summary} />
          </CardPanel>
          <CardPanel note="Tokens" title="Monthly usage">
            <MonthLine height={format === "post" ? 62 : 84} summary={summary} />
          </CardPanel>
          <CardAgents summary={summary} />
          <CardPanel note={ranksBySpend ? "Share of spend" : "Share of tokens"} title="Top models">
            <ol style={{ display: "grid", gap: "calc(11 * var(--u))" }}>
              {models.map((model, index) => (
                <li className="wr-card-model" key={model.model}>
                  <span className="wr-card-label">0{index + 1}</span>
                  <span className="truncate" title={model.model}>
                    {model.model}
                  </span>
                  <strong style={{ fontWeight: 600 }}>{formatTokens(model.totalTokens)}</strong>
                  <span className="wr-card-label" style={{ minWidth: "4.2em", textAlign: "right" }}>
                    {(ranksBySpend
                      ? model.sharePct
                      : tokenShare(model.totalTokens, summary)
                    ).toFixed(1)}
                    %
                  </span>
                  <span
                    aria-hidden="true"
                    className="wr-blocks"
                    style={{
                      background: `linear-gradient(90deg, var(--accent) ${
                        ranksBySpend ? model.sharePct : tokenShare(model.totalTokens, summary)
                      }%, var(--border) 0)`,
                    }}
                  />
                </li>
              ))}
            </ol>
          </CardPanel>
        </div>
      </article>
    </div>
  );
}

function tokenShare(tokens: number, summary: WrappedSummary): number {
  return summary.totalTokens > 0 ? (100 * tokens) / summary.totalTokens : 0;
}

function CardPanel({
  children,
  note,
  title,
}: {
  children: ReactNode;
  note: string;
  title: string;
}) {
  return (
    <section className="wr-panel" style={{ display: "grid", gap: "calc(12 * var(--u))" }}>
      <h3 className="wr-card-heading">
        <span aria-hidden="true" style={{ color: "var(--accent)" }}>
          ■
        </span>
        {title}
        <small>{note}</small>
      </h3>
      {children}
    </section>
  );
}

/** Up to four agents with their share of tokens; the names carry agents without an icon. */
function CardAgents({ summary }: { summary: WrappedSummary }) {
  return (
    <p aria-label="Agents by share of tokens" className="wr-card-agents">
      {summary.agents.slice(0, 4).map((agent) => {
        const Icon = Object.hasOwn(AGENT_ICONS, agent.source)
          ? AGENT_ICONS[agent.source as keyof typeof AGENT_ICONS]
          : undefined;

        return (
          <span key={agent.source}>
            {Icon === undefined ? null : <Icon />}
            {agent.label}
            <span className="wr-card-label">{shareLabel(agent.sharePct)}</span>
          </span>
        );
      })}
    </p>
  );
}

/** A whole percentage; a small but real share never reads "0%". */
function shareLabel(share: number): string {
  return share > 0 && share < 1 ? "<1%" : `${Math.round(share)}%`;
}

/** The year as weeks of dots, busier days bigger and brighter. Days still to come stay blank. */
function ActivityGrid({ summary }: { summary: WrappedSummary }) {
  const { dailySeries, year } = summary;
  const start = `${year}-01-01`;
  const offset = weekdayMondayFirst(start);
  const dates = enumerateDays(start, `${year}-12-31`);
  const byDate = new Map(dailySeries.map((day) => [day.date, day.totalTokens]));
  const peak = Math.max(0, ...byDate.values());
  const last = summary.open ? (dailySeries.at(-1)?.date ?? start) : `${year}-12-31`;
  const weeks = Math.ceil((dates.length + offset) / 7);

  return (
    <div>
      <MonthLabels />
      <svg
        aria-label={`${byDate.size} active days in ${year}`}
        role="img"
        style={{ display: "block", marginTop: "calc(6 * var(--u))", width: "100%" }}
        viewBox={`0 0 ${weeks} 7`}
      >
        {dates.map((date, index) => {
          if (date > last) {
            return null;
          }
          const cell = index + offset;
          const level = activityLevel(byDate.get(date) ?? 0, peak);
          const size = LEVEL_SIZE[level] ?? 0.9;

          return (
            <rect
              fill={level === 0 ? "var(--muted-foreground)" : "var(--accent)"}
              fillOpacity={LEVEL_OPACITY[level]}
              height={size}
              key={date}
              width={size}
              x={Math.floor(cell / 7) + (1 - size) / 2}
              y={(cell % 7) + (1 - size) / 2}
            />
          );
        })}
      </svg>
    </div>
  );
}

function MonthLabels() {
  return (
    <div aria-hidden="true" className="wr-card-months">
      {SHORT_MONTHS.map((month) => (
        <span key={month}>{month}</span>
      ))}
    </div>
  );
}

/** Tokens per month as a line with a diamond per month, dotted down to the axis. */
function MonthLine({ height, summary }: { height: number; summary: WrappedSummary }) {
  const { monthlyTokens, open } = summary;
  const lastActive = monthlyTokens.findLastIndex((tokens) => tokens > 0);
  const months = open ? monthlyTokens.slice(0, Math.max(1, lastActive + 1)) : monthlyTokens;
  const peak = Math.max(1, ...monthlyTokens);
  const peakIndex = monthlyTokens.indexOf(peak);
  const floor = height - 6;
  const points = months.map((tokens, month) => ({
    month,
    x: (month + 0.5) * 50,
    y: floor - (tokens / peak) * (floor - 16),
  }));

  return (
    <div>
      <svg
        aria-label="Tokens per month"
        role="img"
        style={{ display: "block", overflow: "visible", width: "100%" }}
        viewBox={`0 0 600 ${height}`}
      >
        {[16, (16 + floor) / 2, floor].map((y) => (
          <line
            key={y}
            stroke="var(--border)"
            strokeDasharray="1.5 5"
            strokeWidth="1.5"
            x1="0"
            x2="600"
            y1={y}
            y2={y}
          />
        ))}
        {points.map(({ month, x, y }) => (
          <line
            key={month}
            stroke="var(--accent)"
            strokeDasharray="1.5 4"
            strokeOpacity="0.5"
            strokeWidth="1.5"
            x1={x}
            x2={x}
            y1={y}
            y2={floor}
          />
        ))}
        <polyline
          fill="none"
          points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
          stroke="var(--accent)"
          strokeWidth="2"
        />
        {points.map(({ month, x, y }) => (
          <path
            d={`M${x} ${y - 5}l5 5l-5 5l-5-5z`}
            fill={month === peakIndex ? "var(--foreground)" : "var(--accent)"}
            key={month}
          />
        ))}
        {peakIndex >= 0 ? (
          <text
            fill="var(--foreground)"
            fontSize="14"
            fontWeight="600"
            textAnchor={peakIndex === 0 ? "start" : peakIndex === 11 ? "end" : "middle"}
            x={peakIndex === 0 ? 4 : peakIndex === 11 ? 596 : (peakIndex + 0.5) * 50}
            y="7"
          >
            {formatTokens(peak)}
          </text>
        ) : null}
      </svg>
      <div aria-hidden="true" className="wr-card-months" style={{ textAlign: "center" }}>
        {SHORT_MONTHS.map((month) => (
          <span key={month}>{month}</span>
        ))}
      </div>
    </div>
  );
}

export { WrappedCard };

export type { WrappedCardProps };
