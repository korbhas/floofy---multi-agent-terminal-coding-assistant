import * as readline from "node:readline/promises";
import type { PermissionRequest } from "../permissions.js";

/** Synchronous stdin/stdout y/n prompt, used in one-shot (non-interactive-UI) mode. */
export async function cliConfirm(request: PermissionRequest): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(
      `\nPermission requested — ${request.toolName}: ${request.description}\nAllow? [y/N] `
    );
    return answer.trim().toLowerCase().startsWith("y");
  } finally {
    rl.close();
  }
}
