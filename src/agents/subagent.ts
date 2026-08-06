import type { OpenRouterProvider } from "@openrouter/ai-sdk-provider";
import { generateText, stepCountIs } from "ai";
import type { AgentConfig } from "../config.js";
import type { PermissionManager } from "../permissions.js";
import { buildFullTools, buildReadOnlyTools } from "../tools/index.js";
import { ROLES, type RoleName } from "./roles.js";

export interface SubagentContext {
  config: AgentConfig;
  provider: OpenRouterProvider;
  permissions: PermissionManager;
}

export interface SubagentResult {
  summary: string;
}

// Bounded so a subagent can't loop indefinitely against a flaky free model.
const MAX_STEPS = 15;

export async function runSubagent(
  roleName: RoleName,
  brief: string,
  ctx: SubagentContext
): Promise<SubagentResult> {
  const role = ROLES[roleName];
  const toolCtx = { cwd: ctx.config.cwd, permissions: ctx.permissions };
  const tools = role.toolset === "readOnly" ? buildReadOnlyTools(toolCtx) : buildFullTools(toolCtx);

  const result = await generateText({
    model: ctx.provider(role.model(ctx.config)),
    system: role.systemPrompt,
    prompt: brief,
    tools,
    stopWhen: stepCountIs(MAX_STEPS),
  });

  return { summary: result.text };
}
