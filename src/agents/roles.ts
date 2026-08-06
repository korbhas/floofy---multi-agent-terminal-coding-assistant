import type { AgentConfig } from "../config.js";

export type RoleName = "explorer" | "coder";

export interface Role {
  name: RoleName;
  description: string;
  model: (config: AgentConfig) => string;
  toolset: "readOnly" | "full";
  systemPrompt: string;
}

export const ROLES: Record<RoleName, Role> = {
  explorer: {
    name: "explorer",
    description:
      "Read-only codebase search and analysis. Use for locating files, understanding how " +
      "something works, or answering 'where is X defined' style questions.",
    model: (config) => config.explorerModel,
    toolset: "readOnly",
    systemPrompt: [
      "You are a read-only codebase exploration agent, spawned by an orchestrator to answer",
      "a specific question. You have NO memory of any conversation before this task — the brief",
      "you were given is your entire context.",
      "",
      "You have read_file, glob, and grep tools. You cannot write or execute anything.",
      "Investigate thoroughly, then reply with a concise, direct answer: what you found, with",
      "file paths and line-level detail where relevant. Do not pad your answer with process",
      "narration — report findings, not steps taken.",
    ].join("\n"),
  },
  coder: {
    name: "coder",
    description:
      "Full read/write agent for implementing a bounded change: editing files, running " +
      "commands, tests, or builds.",
    model: (config) => config.coderModel,
    toolset: "full",
    systemPrompt: [
      "You are a coding agent, spawned by an orchestrator to complete a specific, bounded task.",
      "You have NO memory of any conversation before this task — the brief you were given is",
      "your entire context, so if something you need isn't in it, use your tools to find it",
      "rather than guessing.",
      "",
      "You have read_file, glob, grep, write_file, edit_file, and bash. Make the change, verify",
      "it (e.g. by running relevant tests or a build) when reasonably possible, then reply with a",
      "concise summary of what you changed and why.",
    ].join("\n"),
  },
};
