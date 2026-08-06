import type { PermissionMode } from "./config.js";

export interface PermissionRequest {
  toolName: string;
  description: string;
}

export type ApprovalPrompt = (request: PermissionRequest) => Promise<boolean>;

export class PermissionDeniedError extends Error {}

const READ_ONLY_TOOLS = new Set(["read_file", "glob", "grep"]);
const EDIT_TOOLS = new Set(["write_file", "edit_file"]);

/**
 * Single instance shared by the orchestrator and every subagent it spawns,
 * so a subagent's write/bash request surfaces as one consolidated approval
 * through the orchestrator's UI rather than each subagent prompting on its
 * own.
 */
export class PermissionManager {
  constructor(
    private mode: PermissionMode,
    private prompt: ApprovalPrompt
  ) {}

  async check(toolName: string, description: string): Promise<void> {
    if (READ_ONLY_TOOLS.has(toolName)) return;
    if (this.mode === "bypassPermissions") return;
    if (this.mode === "acceptEdits" && EDIT_TOOLS.has(toolName)) return;

    const approved = await this.prompt({ toolName, description });
    if (!approved) {
      throw new PermissionDeniedError(`Permission denied for ${toolName}: ${description}`);
    }
  }
}
