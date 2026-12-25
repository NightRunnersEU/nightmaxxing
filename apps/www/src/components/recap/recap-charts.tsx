import { useId } from "react";

import { dayNumber, enumerateDays, weekdayMondayFirst } from "../../lib/dates";
import type { RecapSummary } from "../../lib/recap";
import type { WrappedSummary } from "../../lib/wrapped";

function TokenCurve({ summary }: { summary: RecapSummary }) {
  const id = useId();
  const { dailySeries, totalTokens, halfwayDate } = summary;
  if (dailySeries.length < 2) return null;
  const first = dayNumber(dailySeries[0]!.date);
  const span = dayNumber(dailySeries.at(-1)!.date) - first + 1;
  let sum = 0,
    midX = 0,
    midY = 0;
  // Include zero-use days in the horizontal scale without inventing usage in gaps.
  const points = ["0,148"];
  for (const day of dailySeries) {
    const offset = dayNumber(day.date) - first;
    points.push(`${(offset / span) * 444},${148 - (140 * sum) / totalTokens}`);
    sum += day.totalTokens;
    const x = ((offset + 1) / span) * 444;
    const y = 148 - (140 * sum) / totalTokens;
    points.push(`${x},${y}`);
    if (day.date === halfwayDate) {
      midX = x;
      midY = y;
    }
  }
  const line = points.join(" ");
  return (
    <svg
      viewBox="-6 0 456 152"
      className="tm-chart-sweep block w-full"
      role="img"
      aria-label="Cumulative tokens, with the halfway day marked"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--accent)" stopOpacity=".38" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity=".02" />
        </linearGradient>
      </defs>
      <polygon points={line + " 444,148"} fill={`url(#${id})`} />
      <polyline
        points={line}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <line
        x1={midX}
        x2={midX}
        y1={midY}
        y2="148"
        stroke="currentColor"
        strokeOpacity=".55"
        strokeDasharray="3 4"
      />
      <circle
        cx={midX}
        cy={midY}
        r="5"
        fill="var(--foreground)"
        stroke="var(--background)"
        strokeWidth="2"
      />
    </svg>
  );
}

/** Every day of the year; days still to come in a running year stay blank. */
function StreakCalendar({ summary }: { summary: WrappedSummary }) {
  const { streak, year } = summary;
  if (!streak) return null;
  const active = new Set(summary.dailySeries.map((day) => day.date));
  const last = summary.open ? summary.dailySeries.at(-1)?.date : undefined;
  const start = `${year}-01-01`;
  const dates = enumerateDays(start, `${year}-12-31`);
  const offset = weekdayMondayFirst(start);
  const weeks = Math.ceil((dates.length + offset) / 7);
  return (
    <div
      className="tm-chart-sweep"
      role="img"
      aria-label={`${year} activity by week, with the longest streak highlighted`}
    >
      <svg viewBox={`0 0 ${weeks * 10 - 2} 96`} className="block w-full" aria-hidden>
        {dates.map((day, i) => {
          const index = i + offset;
          if (last !== undefined && day > last) return null;
          const inRun = day >= streak.start && day <= streak.end;
          return (
            <rect
              key={day}
              x={Math.floor(index / 7) * 10}
              y={(index % 7) * 14}
              width="8"
              height="12"
              className={
                inRun
                  ? "fill-recap-accent"
                  : active.has(day)
                    ? "fill-accent/45"
                    : "fill-foreground/10"
              }
            />
          );
        })}
      </svg>
      <div className="relative mt-3 flex justify-between text-xs font-medium text-muted-foreground sm:text-sm">
        <span>Jan</span>
        {(["05", "09"] as const).map((month) => {
          const firstDay = dayNumber(`${year}-${month}-01`) - dayNumber(start);
          const week = Math.floor((offset + firstDay) / 7);
          return (
            <span
              key={month}
              className="absolute -translate-x-1/2"
              style={{ left: `${(100 * week) / weeks}%` }}
            >
              {month === "05" ? "May" : "Sep"}
            </span>
          );
        })}
        <span>Dec</span>
      </div>
    </div>
  );
}

export { StreakCalendar, TokenCurve };
