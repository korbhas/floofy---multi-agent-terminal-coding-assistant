#!/usr/bin/env node
import { Command } from "commander";
import { render } from "ink";
import React from "react";
import { ConfigError, resolveConfig, type PermissionMode } from "./config.js";
import { ModelCapabilityError } from "./models.js";
import { createSession } from "./session.js";
import { cliConfirm } from "./ui/cliConfirm.js";
import { App } from "./ui/App.js";

const program = new Command();

program
  .name("floofy")
  .description("A multi-agent terminal coding assistant")
  .option("-p, --print <task>", "run one task non-interactively and print the result, then exit")
  .option("--model <id>", "OpenRouter model id to use for every role")
  .option("--orchestrator-model <id>", "override the orchestrator model")
  .option("--coder-model <id>", "override the coder subagent model")
  .option("--explorer-model <id>", "override the explorer subagent model")
  .option(
    "--permission-mode <mode>",
    "default | acceptEdits | bypassPermissions",
    "default"
  )
  .parse(process.argv);

const opts = program.opts<{
  print?: string;
  model?: string;
  orchestratorModel?: string;
  coderModel?: string;
  explorerModel?: string;
  permissionMode: string;
}>();

async function main() {
  const config = resolveConfig({
    model: opts.model,
    orchestratorModel: opts.orchestratorModel,
    coderModel: opts.coderModel,
    explorerModel: opts.explorerModel,
    permissionMode: opts.permissionMode as PermissionMode,
  });

  if (opts.print) {
    const session = await createSession(config, cliConfirm);
    const result = await session.runTurn(opts.print, {
      onTextDelta: (delta) => process.stdout.write(delta),
      onSubagentStart: (role, brief) =>
        process.stderr.write(`\n[task:${role}] ${brief}\n`),
      onSubagentEnd: (role, summary) =>
        process.stderr.write(`[task:${role} done] ${summary}\n`),
    });
    if (!result.endsWith("\n")) process.stdout.write("\n");
    return;
  }

  render(<App config={config} />);
}

main().catch((err) => {
  if (err instanceof ConfigError || err instanceof ModelCapabilityError) {
    console.error(err.message);
  } else {
    console.error(err);
  }
  process.exit(1);
});
