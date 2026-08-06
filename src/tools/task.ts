import { tool, type Tool } from "ai";
import { z } from "zod";
import type { SubagentContext } from "../agents/subagent.js";
import { runSubagent } from "../agents/subagent.js";
import type { RoleName } from "../agents/roles.js";

export interface TaskToolContext extends SubagentContext {
  onSubagentStart?: (role: RoleName, brief: string) => void;
  onSubagentEnd?: (role: RoleName, summary: string) => void;
}

export function buildTaskTool(ctx: TaskToolContext): Tool {
  return tool({
    description: [
      "Delegate a self-contained subtask to a subagent. The subagent has NO knowledge of this",
      "conversation — write a complete, standalone brief containing everything it needs: what to",
      "do, relevant file paths, and what a good result looks like.",
      "",
      "Use role 'explorer' for read-only codebase search/analysis (cheap, fast, no side effects).",
      "Use role 'coder' for tasks that need to read AND write files or run commands.",
    ].join("\n"),
    inputSchema: z.object({
      role: z.enum(["explorer", "coder"]),
      brief: z.string().describe("A complete, self-contained task description for the subagent"),
    }),
    execute: async ({ role, brief }) => {
      ctx.onSubagentStart?.(role, brief);
      const result = await runSubagent(role, brief, ctx);
      ctx.onSubagentEnd?.(role, result.summary);
      return result;
    },
  });
}
