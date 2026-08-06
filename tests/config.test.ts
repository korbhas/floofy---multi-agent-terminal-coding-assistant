import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigError, resolveConfig } from "../src/config.js";

const ENV_KEYS = [
  "OPENROUTER_API_KEY",
  "FLOOFY_ORCHESTRATOR_MODEL",
  "FLOOFY_CODER_MODEL",
  "FLOOFY_EXPLORER_MODEL",
  "FLOOFY_PERMISSION_MODE",
] as const;

let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

describe("resolveConfig", () => {
  it("throws ConfigError when OPENROUTER_API_KEY is missing", () => {
    expect(() => resolveConfig()).toThrow(ConfigError);
  });

  it("falls back to default models when nothing is overridden", () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    const config = resolveConfig();
    expect(config.orchestratorModel).toBeTruthy();
    expect(config.coderModel).toBeTruthy();
    expect(config.explorerModel).toBeTruthy();
    expect(config.permissionMode).toBe("default");
  });

  it("a single --model override applies to every role", () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    const config = resolveConfig({ model: "some/model:free" });
    expect(config.orchestratorModel).toBe("some/model:free");
    expect(config.coderModel).toBe("some/model:free");
    expect(config.explorerModel).toBe("some/model:free");
  });

  it("per-role overrides take priority over --model", () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    const config = resolveConfig({ model: "shared:free", explorerModel: "explorer:free" });
    expect(config.explorerModel).toBe("explorer:free");
    expect(config.orchestratorModel).toBe("shared:free");
  });

  it("rejects an invalid permission mode", () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    expect(() => resolveConfig({ permissionMode: "yolo" as never })).toThrow(ConfigError);
  });
});
