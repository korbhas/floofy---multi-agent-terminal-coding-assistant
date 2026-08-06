import "dotenv/config";

export type PermissionMode = "default" | "acceptEdits" | "bypassPermissions";

export interface AgentConfig {
  apiKey: string;
  orchestratorModel: string;
  coderModel: string;
  explorerModel: string;
  permissionMode: PermissionMode;
  cwd: string;
}

export class ConfigError extends Error {}

// Free OpenRouter models, verified at build time to (a) actually be free
// right now and (b) pass the tool-calling capability check. OpenRouter's
// free lineup changes often and providers routinely drop out — re-verify at
// https://openrouter.ai/models?max_price=0&supported_parameters=tools
// if these start failing. The startup capability check (src/models.ts)
// will fail loudly rather than silently misbehaving if a model stops working.
const DEFAULT_MODELS = {
  orchestrator: "nvidia/nemotron-3-super-120b-a12b:free",
  coder: "nvidia/nemotron-3-super-120b-a12b:free",
  explorer: "nvidia/nemotron-3-nano-30b-a3b:free",
};

export interface ConfigOverrides {
  model?: string;
  orchestratorModel?: string;
  coderModel?: string;
  explorerModel?: string;
  permissionMode?: PermissionMode;
}

export function resolveConfig(overrides: ConfigOverrides = {}): AgentConfig {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new ConfigError(
      "OPENROUTER_API_KEY is not set. Add it to a .env file in the current " +
        "directory or export it in your shell."
    );
  }

  const orchestratorModel =
    overrides.orchestratorModel ??
    overrides.model ??
    process.env.FLOOFY_ORCHESTRATOR_MODEL ??
    DEFAULT_MODELS.orchestrator;
  const coderModel =
    overrides.coderModel ??
    overrides.model ??
    process.env.FLOOFY_CODER_MODEL ??
    DEFAULT_MODELS.coder;
  const explorerModel =
    overrides.explorerModel ??
    overrides.model ??
    process.env.FLOOFY_EXPLORER_MODEL ??
    DEFAULT_MODELS.explorer;

  const rawMode =
    overrides.permissionMode ?? process.env.FLOOFY_PERMISSION_MODE ?? "default";
  const permissionMode = assertPermissionMode(rawMode);

  return {
    apiKey,
    orchestratorModel,
    coderModel,
    explorerModel,
    permissionMode,
    cwd: process.cwd(),
  };
}

function assertPermissionMode(value: string): PermissionMode {
  if (value === "default" || value === "acceptEdits" || value === "bypassPermissions") {
    return value;
  }
  throw new ConfigError(
    `Invalid permission mode "${value}". Expected one of: default, acceptEdits, bypassPermissions.`
  );
}
