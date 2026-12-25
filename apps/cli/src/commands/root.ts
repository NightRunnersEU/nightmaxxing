import { Command } from "effect/cli";

import packageJson from "../../package.json";
import { verboseGlobalFlag } from "../errors";
import { bootstrapCommand } from "./bootstrap";
import { loginCommand } from "./login";
import { logoutCommand } from "./logout";
import { recapCommand } from "./recap";
import { serviceCommand } from "./service";
import { statsCommand } from "./stats";
import { syncCommand } from "./sync";
import { upgradeCommand } from "./upgrade";
import { whoamiCommand } from "./whoami";

const nightmaxxingCommand = Command.make("nightmaxxing").pipe(
  Command.withDescription("Sync your LLM token usage to the nightmaxxing leaderboard"),
  Command.withGlobalFlags([verboseGlobalFlag]),
  Command.withSubcommands([
    bootstrapCommand,
    loginCommand,
    logoutCommand,
    whoamiCommand,
    statsCommand,
    recapCommand,
    syncCommand,
    upgradeCommand,
    serviceCommand,
  ]),
);

const runNightmaxxingCommand = Command.runWith(nightmaxxingCommand, {
  version: packageJson.version,
});

export { runNightmaxxingCommand };
