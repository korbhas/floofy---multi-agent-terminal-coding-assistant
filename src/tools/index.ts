import { tool, type Tool } from "ai";
import { z } from "zod";
import type { PermissionManager } from "../permissions.js";
import {
  editFile,
  globFiles,
  grepFiles,
  readFile,
  runBash,
  writeFile,
} from "./handlers.js";

export interface ToolContext {
  cwd: string;
  permissions: PermissionManager;
}

export function buildReadOnlyTools(ctx: ToolContext): Record<string, Tool> {
  return {
    read_file: readFileTool(ctx),
    glob: globTool(ctx),
    grep: grepTool(ctx),
  };
}

export function buildFullTools(ctx: ToolContext): Record<string, Tool> {
  return {
    ...buildReadOnlyTools(ctx),
    write_file: writeFileTool(ctx),
    edit_file: editFileTool(ctx),
    bash: bashTool(ctx),
  };
}

function readFileTool({ cwd }: ToolContext): Tool {
  return tool({
    description: "Read the contents of a file, relative to the working directory.",
    inputSchema: z.object({ path: z.string().describe("File path relative to cwd") }),
    execute: async ({ path: filePath }) => {
      const content = await readFile(cwd, filePath);
      return { content };
    },
  });
}

function globTool({ cwd }: ToolContext): Tool {
  return tool({
    description:
      "Find files matching a glob pattern (supports * and **), relative to the working directory.",
    inputSchema: z.object({ pattern: z.string().describe("Glob pattern, e.g. src/**/*.ts") }),
    execute: async ({ pattern }) => globFiles(cwd, pattern),
  });
}

function grepTool({ cwd }: ToolContext): Tool {
  return tool({
    description: "Search file contents for a regex pattern, optionally scoped by a glob.",
    inputSchema: z.object({
      pattern: z.string().describe("Regular expression to search for"),
      filePattern: z.string().optional().describe("Glob to scope the search, e.g. src/**/*.ts"),
    }),
    execute: async ({ pattern, filePattern }) => grepFiles(cwd, pattern, filePattern),
  });
}

function writeFileTool({ cwd, permissions }: ToolContext): Tool {
  return tool({
    description: "Create or overwrite a file with the given content.",
    inputSchema: z.object({
      path: z.string().describe("File path relative to cwd"),
      content: z.string(),
    }),
    execute: async ({ path: filePath, content }) => {
      await permissions.check("write_file", `Write ${content.length} bytes to ${filePath}`);
      await writeFile(cwd, filePath, content);
      return { ok: true };
    },
  });
}

function editFileTool({ cwd, permissions }: ToolContext): Tool {
  return tool({
    description:
      "Replace an exact string in a file with a new string. old_string must match exactly " +
      "once unless replace_all is set.",
    inputSchema: z.object({
      path: z.string().describe("File path relative to cwd"),
      old_string: z.string(),
      new_string: z.string(),
      replace_all: z.boolean().optional(),
    }),
    execute: async ({ path: filePath, old_string, new_string, replace_all }) => {
      await permissions.check("edit_file", `Edit ${filePath}`);
      await editFile(cwd, filePath, old_string, new_string, { replaceAll: replace_all });
      return { ok: true };
    },
  });
}

function bashTool({ cwd, permissions }: ToolContext): Tool {
  return tool({
    description: "Run a shell command in the working directory (git, tests, builds, etc).",
    inputSchema: z.object({ command: z.string() }),
    execute: async ({ command }) => {
      await permissions.check("bash", `Run: ${command}`);
      return runBash(cwd, command);
    },
  });
}
