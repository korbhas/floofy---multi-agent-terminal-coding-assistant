# floofy

A multi-agent terminal coding assistant. An orchestrator talks to you directly and
delegates bounded subtasks to subagents — `explorer` for read-only codebase search,
`coder` for tasks that need to read and write files or run commands — the same
orchestrator/subagent pattern Claude Code itself uses.

It runs on free models via [OpenRouter](https://openrouter.ai), so it costs nothing
to run.

## How it works

- **Orchestrator + subagents.** The orchestrator can act directly (read/write/edit/glob/grep/bash)
  or delegate via a `task` tool. Subagents start with **zero prior context** — the orchestrator
  has to write a complete, self-contained brief, which keeps subagent token usage bounded and
  forces good delegation instead of dumping full conversation history into every subtask.
- **Permission-gated writes.** File writes, edits, and shell commands go through a permission
  check before running. A subagent's permission request bubbles up through the orchestrator as
  one consolidated approval, rather than each subagent prompting independently.
- **Startup capability check.** Free OpenRouter models vary wildly in whether they support
  reliable tool calling — some don't support it at all, some do it inconsistently. Before letting
  the orchestrator run, floofy verifies the configured model can actually emit a tool call, and
  fails loudly with a clear error if it can't, instead of misbehaving silently mid-session.

## Setup

```bash
npm install
```

Create a `.env` file with an [OpenRouter API key](https://openrouter.ai/keys):

```
OPENROUTER_API_KEY=sk-or-...
```

Build:

```bash
npm run build
```

## Usage

Interactive REPL (default):

```bash
node dist/index.js
```

One-shot mode, for scripting/CI:

```bash
node dist/index.js -p "add a .gitignore entry for build artifacts"
```

### Flags

| Flag | Description |
| --- | --- |
| `-p, --print <task>` | Run one task non-interactively, print the result, exit |
| `--model <id>` | OpenRouter model id to use for every role |
| `--orchestrator-model <id>` | Override just the orchestrator model |
| `--coder-model <id>` | Override just the coder subagent model |
| `--explorer-model <id>` | Override just the explorer subagent model |
| `--permission-mode <mode>` | `default` (prompt for writes/edits/bash) \| `acceptEdits` (auto-approve writes/edits, still prompt for bash) \| `bypassPermissions` (never prompt) |

Defaults can also be set via env vars: `FLOOFY_ORCHESTRATOR_MODEL`, `FLOOFY_CODER_MODEL`,
`FLOOFY_EXPLORER_MODEL`, `FLOOFY_PERMISSION_MODE`.

## A note on free models

The default models are whatever was verified free-and-tool-calling-capable on OpenRouter at
the time of writing. OpenRouter's free lineup changes often — models get deprecated, rate
limited, or dropped by providers without much warning. If the startup capability check starts
failing, pick a new model from the [free + tool-calling list](https://openrouter.ai/models?max_price=0&supported_parameters=tools)
and pass it via `--model` (or update the defaults in `src/config.ts`).

## Current limitations (v1)

- **No retries.** A rate limit or transient API error surfaces as a hard failure — no automatic
  backoff/retry.
- **No session persistence.** Each run is a fresh conversation.
- **Single-writer concurrency.** Subagents can run concurrently only if they're read-only;
  file mutation is serialized through one writer at a time. Git-worktree-per-subagent is a
  natural next step if that becomes a real bottleneck.
- **No MCP support yet**, though the internal tool interface (name, schema, async handler) is
  shaped to make an MCP adapter a follow-on, not a redesign.

## Testing

```bash
npm test        # unit tests for tool handlers, permission logic, config resolution
npm run typecheck
```
