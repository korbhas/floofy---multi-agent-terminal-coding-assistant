import { exec } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execAsync = promisify(exec);

const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next"]);

export class ToolError extends Error {}

function resolveInCwd(cwd: string, target: string): string {
  const resolved = path.resolve(cwd, target);
  if (resolved !== cwd && !resolved.startsWith(cwd + path.sep)) {
    throw new ToolError(`Path "${target}" resolves outside the working directory.`);
  }
  return resolved;
}

export async function readFile(cwd: string, filePath: string): Promise<string> {
  const resolved = resolveInCwd(cwd, filePath);
  try {
    return await fs.readFile(resolved, "utf-8");
  } catch (err) {
    throw new ToolError(`Failed to read "${filePath}": ${(err as Error).message}`);
  }
}

export async function writeFile(cwd: string, filePath: string, content: string): Promise<void> {
  const resolved = resolveInCwd(cwd, filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, content, "utf-8");
}

export interface EditFileOptions {
  replaceAll?: boolean;
}

export async function editFile(
  cwd: string,
  filePath: string,
  oldString: string,
  newString: string,
  options: EditFileOptions = {}
): Promise<void> {
  const resolved = resolveInCwd(cwd, filePath);
  const content = await fs.readFile(resolved, "utf-8");

  const occurrences = content.split(oldString).length - 1;
  if (occurrences === 0) {
    throw new ToolError(`old_string not found in "${filePath}".`);
  }
  if (occurrences > 1 && !options.replaceAll) {
    throw new ToolError(
      `old_string is not unique in "${filePath}" (${occurrences} matches). ` +
        "Provide more context to make it unique, or pass replace_all."
    );
  }

  const updated = options.replaceAll
    ? content.split(oldString).join(newString)
    : content.replace(oldString, newString);

  await fs.writeFile(resolved, updated, "utf-8");
}

export interface GlobResult {
  files: string[];
  truncated: boolean;
}

const MAX_RESULTS = 200;

export async function globFiles(cwd: string, pattern: string): Promise<GlobResult> {
  const regex = globToRegExp(pattern);
  const matches: string[] = [];
  let truncated = false;

  async function walk(dir: string): Promise<void> {
    if (truncated) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (truncated) return;
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await walk(path.join(dir, entry.name));
      } else {
        const relative = path.relative(cwd, path.join(dir, entry.name));
        if (regex.test(relative)) {
          matches.push(relative);
          if (matches.length >= MAX_RESULTS) {
            truncated = true;
            return;
          }
        }
      }
    }
  }

  await walk(cwd);
  return { files: matches.sort(), truncated };
}

function globToRegExp(pattern: string): RegExp {
  const segments = pattern.split("/");
  const parts = segments.map((segment, i) => {
    if (segment === "**") {
      // Zero or more whole path segments, so `src/**/*.ts` also matches `src/a.ts`.
      return "(?:.*/)?";
    }
    const isLast = i === segments.length - 1;
    return segmentToRegExp(segment) + (isLast ? "" : "/");
  });
  return new RegExp(`^${parts.join("")}$`);
}

function segmentToRegExp(segment: string): string {
  let out = "";
  for (const c of segment) {
    if (c === "*") {
      out += "[^/]*";
    } else if (c === "?") {
      out += "[^/]";
    } else if (".+^${}()|[]\\".includes(c)) {
      out += "\\" + c;
    } else {
      out += c;
    }
  }
  return out;
}

export interface GrepMatch {
  file: string;
  line: number;
  text: string;
}

export interface GrepResult {
  matches: GrepMatch[];
  truncated: boolean;
}

export async function grepFiles(
  cwd: string,
  pattern: string,
  filePattern?: string
): Promise<GrepResult> {
  const regex = new RegExp(pattern);
  const fileRegex = filePattern ? globToRegExp(filePattern) : null;
  const matches: GrepMatch[] = [];
  let truncated = false;

  async function walk(dir: string): Promise<void> {
    if (truncated) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (truncated) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await walk(full);
        continue;
      }
      const relative = path.relative(cwd, full);
      if (fileRegex && !fileRegex.test(relative)) continue;

      let content: string;
      try {
        content = await fs.readFile(full, "utf-8");
      } catch {
        continue; // skip unreadable/binary files
      }
      const lines = content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (regex.test(lines[i])) {
          matches.push({ file: relative, line: i + 1, text: lines[i].slice(0, 300) });
          if (matches.length >= MAX_RESULTS) {
            truncated = true;
            return;
          }
        }
      }
    }
  }

  await walk(cwd);
  return { matches, truncated };
}

export interface BashResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

const BASH_TIMEOUT_MS = 60_000;
const BASH_MAX_BUFFER = 1024 * 1024;

export async function runBash(cwd: string, command: string): Promise<BashResult> {
  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd,
      timeout: BASH_TIMEOUT_MS,
      maxBuffer: BASH_MAX_BUFFER,
      shell: "/bin/bash",
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; code?: number; message: string };
    if (typeof e.code === "number") {
      return { stdout: e.stdout ?? "", stderr: e.stderr ?? "", exitCode: e.code };
    }
    throw new ToolError(`bash command failed: ${e.message}`);
  }
}
