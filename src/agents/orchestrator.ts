import type { OpenRouterProvider } from "@openrouter/ai-sdk-provider";
import { type ModelMessage, stepCountIs, streamText } from "ai";
import type { AgentConfig } from "../config.js";
import type { PermissionManager } from "../permissions.js";
import { buildFullTools } from "../tools/index.js";
import { buildTaskTool } from "../tools/task.js";
import type { RoleName } from "./roles.js";

const SYSTEM_PROMPT = [
  "You are floofy, a multi-agent terminal coding assistant. You talk to the user directly and",
  "can act yourself using your own tools (read_file, glob, grep, write_file, edit_file, bash),",
  "or delegate bounded subtasks to subagents via the 'task' tool when that's a better fit —",
  "e.g. a broad codebase search (role: explorer) or a self-contained implementation task you'd",
  "rather hand off (role: coder).",
  "",
  "Subagents start with NO context beyond the brief you give them, so write complete, specific",
  "briefs. Prefer doing small, quick things yourself; delegate when a subtask is substantial",
  "enough to benefit from a focused, separate context.",
  "",
  "Be direct and concise. State what you did, not what you're about to do.",
].join("\n");

// Bounded so a turn can't loop indefinitely against a flaky free model.
const MAX_STEPS = 30;

export interface OrchestratorEvents {
  onTextDelta?: (text: string) => void;
  onSubagentStart?: (role: RoleName, brief: string) => void;
  onSubagentEnd?: (role: RoleName, summary: string) => void;
  onToolCall?: (toolName: string, input: unknown) => void;
}

export class Orchestrator {
  private messages: ModelMessage[] = [];

  constructor(
    private config: AgentConfig,
    private provider: OpenRouterProvider,
    private permissions: PermissionManager
  ) {}

  async runTurn(userMessage: string, events: OrchestratorEvents = {}): Promise<string> {
    this.messages.push({ role: "user", content: userMessage });

    const toolCtx = { cwd: this.config.cwd, permissions: this.permissions };
    const tools = {
      ...buildFullTools(toolCtx),
      task: buildTaskTool({
        config: this.config,
        provider: this.provider,
        permissions: this.permissions,
        onSubagentStart: events.onSubagentStart,
        onSubagentEnd: events.onSubagentEnd,
      }),
    };

    const result = streamText({
      model: this.provider(this.config.orchestratorModel),
      system: SYSTEM_PROMPT,
      messages: this.messages,
      tools,
      stopWhen: stepCountIs(MAX_STEPS),
      onToolExecutionStart: ({ toolCall }) => {
        events.onToolCall?.(toolCall.toolName, toolCall.input);
      },
    });

    let finalText = "";
    for await (const delta of result.textStream) {
      finalText += delta;
      events.onTextDelta?.(delta);
    }

    this.messages.push(...(await result.responseMessages));
    return finalText;
  }
}
