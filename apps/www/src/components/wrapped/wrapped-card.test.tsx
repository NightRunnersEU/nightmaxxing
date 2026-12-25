import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { FIXTURE_DAILY, wrappedFixture } from "../../lib/wrapped-fixture";
import { SCENES } from "./scenes";
import { WrappedCard } from "./wrapped-card";

function render(props: Partial<Parameters<typeof WrappedCard>[0]> = {}) {
  return renderToStaticMarkup(
    <WrappedCard format="wide" scene="earthrise" summary={wrappedFixture()} {...props} />,
  );
}

describe("WrappedCard", () => {
  it("is complete without JavaScript, which is off when previews are captured", () => {
    const markup = render();

    expect(markup).toContain(`src="${SCENES["earthrise"].still}"`);
    for (const text of ["@alice", "2026", "32M", "$24.00", "3 days", "claude-sonnet-5-5"]) {
      expect(markup).toContain(text);
    }
    expect(markup).toContain("Claude Code");
    expect(markup).toContain("Share of spend");
  });

  it("carries no dollar figure when spend is hidden, and ranks by tokens", () => {
    const markup = render({ showSpend: false });

    expect(markup).not.toContain("$");
    expect(markup).not.toContain("spend");
    expect(markup).toContain("Share of tokens");
    expect(markup).toContain("Cache hit rate");
  });

  it("leaves days still to come blank in a running year, and fills in a closed one", () => {
    const cells = (markup: string) => markup.match(/<rect fill=/g)?.length;

    // Through the last recorded day, August 11.
    expect(cells(render())).toBe(223);
    expect(
      cells(render({ summary: wrappedFixture({ now: new Date("2027-03-01T00:00:00Z") }) })),
    ).toBe(365);
  });

  it("draws a year with a single unpriced day and a very long model name", () => {
    const summary = wrappedFixture({
      daily: {
        ...FIXTURE_DAILY,
        days: [{ ...FIXTURE_DAILY.days[0]!, key: "m".repeat(256), spendUsd: 0 }],
      },
    });
    const markup = render({ format: "story", summary });

    expect(markup).toContain('data-format="story"');
    expect(markup).toContain("1 day");
    expect(markup).toContain("Share of tokens");
    expect(markup).not.toContain("NaN");
    expect(markup).toContain("100.0");
  });
});
