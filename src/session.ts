import { Orchestrator, type OrchestratorEvents } from "./agents/orchestrator.js";
import type { AgentConfig } from "./config.js";
import { checkToolCallingSupport, makeProvider } from "./models.js";
import type { ApprovalPrompt } from "./permissions.js";
import { PermissionManager } from "./permissions.js";

export interface Session {
  runTurn(userMessage: string, events?: OrchestratorEvents): Promise<string>;
}

/**
 * Builds one orchestrator session shared by both the REPL and one-shot
 * entry points, so turn handling only exists in one place. Verifies the
 * orchestrator model actually supports tool calling before returning —
 * fail loudly at startup rather than silently mid-conversation.
 */
export async function createSession(
  config: AgentConfig,
  approvalPrompt: ApprovalPrompt
): Promise<Session> {
  const provider = makeProvider(config);
  await checkToolCallingSupport(provider, config.orchestratorModel);

  const permissions = new PermissionManager(config.permissionMode, approvalPrompt);
  const orchestrator = new Orchestrator(config, provider, permissions);

  return {
    runTurn: (userMessage, events) => orchestrator.runTurn(userMessage, events),
  };
}
