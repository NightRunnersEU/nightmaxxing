# CLI Instructions

## CLI Output Style

- Foreground human CLI commands should wrap async work in `humanSpinner` inside `humanFrame`.
  This includes network calls, filesystem writes, subprocesses, scheduler changes, package-manager
  updates, browser opens, and other operations that can visibly pause.
- Keep machine output clean: `--json`, `silent`, and scheduled/background service paths must not emit
  spinners or decorative human logs.
- Prefer shared output helpers (`humanFrame`, `humanSpinner`, `humanLog`, `formatUrl`,
  `formatHighlight`, `writeJson`) over raw `console` output in foreground commands.
- Spinner rows should resolve into the final success or error row for that operation instead of adding
  a separate duplicate row.
- Do not use indefinite spinners while waiting for external user action; show the actionable
  URL/code/instruction and then wait quietly.

## Shared Website Code

- `nightmaxxing recap` shows the website's Wrapped with the website's code. Import from `apps/www`
  only through `src/recap/wrapped.ts`, and don't move those files into a package: most are
  upstream's, and moving them turns every upstream change to them into a merge conflict.
- What it pulls in must stay free of React and the DOM. A change to Wrapped's personas, figures or
  wording reaches the terminal only with a CLI release.
