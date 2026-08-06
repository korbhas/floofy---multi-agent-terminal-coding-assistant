import { createOpenRouter, type OpenRouterProvider } from "@openrouter/ai-sdk-provider";
import { generateText, tool } from "ai";
import { z } from "zod";
import type { AgentConfig } from "./config.js";

export function makeProvider(config: AgentConfig): OpenRouterProvider {
  return createOpenRouter({ apiKey: config.apiKey });
}

export class ModelCapabilityError extends Error {}

/**
 * Free OpenRouter models vary wildly in whether they support reliable tool
 * calling. Since the whole orchestrator/subagent architecture depends on
 * structured tool calls, verify each configured model can actually do this
 * before letting it run — rather than failing confusingly mid-session.
 */
export async function checkToolCallingSupport(
  provider: OpenRouterProvider,
  modelId: string
): Promise<void> {
  let toolCalled = false;

  try {
    const result = await generateText({
      model: provider(modelId),
      messages: [
        {
          role: "user",
          content:
            'Call the `ping` tool with echo set to "ok". Respond with only the tool call, no text.',
        },
      ],
      tools: {
        ping: tool({
          description: "Echoes back the given value. Used to verify tool calling works.",
          inputSchema: z.object({ echo: z.string() }),
          execute: async ({ echo }) => ({ echo }),
        }),
      },
      toolChoice: "required",
      maxRetries: 0,
    });
    toolCalled = result.toolCalls.some((call) => call.toolName === "ping");
  } catch (err) {
    throw new ModelCapabilityError(
      `Model "${modelId}" failed the startup tool-calling check: ${(err as Error).message}\n` +
        "Pick a different free model at https://openrouter.ai/models?max_price=0&supported_parameters=tools"
    );
  }

  if (!toolCalled) {
    throw new ModelCapabilityError(
      `Model "${modelId}" did not emit a tool call during the startup check. ` +
        "This model doesn't reliably support tool calling, which floofy's agents require.\n" +
        "Pick a different free model at https://openrouter.ai/models?max_price=0&supported_parameters=tools"
    );
  }
}
