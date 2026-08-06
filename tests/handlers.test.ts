import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  editFile,
  globFiles,
  grepFiles,
  readFile,
  runBash,
  ToolError,
  writeFile,
} from "../src/tools/handlers.js";

let cwd: string;

beforeEach(async () => {
  cwd = await fs.mkdtemp(path.join(os.tmpdir(), "floofy-test-"));
});

afterEach(async () => {
  await fs.rm(cwd, { recursive: true, force: true });
});

describe("readFile / writeFile", () => {
  it("writes then reads a file", async () => {
    await writeFile(cwd, "hello.txt", "hi there");
    expect(await readFile(cwd, "hello.txt")).toBe("hi there");
  });

  it("creates parent directories on write", async () => {
    await writeFile(cwd, "nested/dir/file.txt", "content");
    expect(await readFile(cwd, "nested/dir/file.txt")).toBe("content");
  });

  it("throws ToolError reading a missing file", async () => {
    await expect(readFile(cwd, "missing.txt")).rejects.toThrow(ToolError);
  });

  it("rejects paths that escape the working directory", async () => {
    await expect(readFile(cwd, "../../etc/passwd")).rejects.toThrow(ToolError);
  });
});

describe("editFile", () => {
  it("replaces a unique match", async () => {
    await writeFile(cwd, "f.txt", "const a = 1;\nconst b = 2;");
    await editFile(cwd, "f.txt", "const a = 1;", "const a = 42;");
    expect(await readFile(cwd, "f.txt")).toBe("const a = 42;\nconst b = 2;");
  });

  it("throws when old_string is not found", async () => {
    await writeFile(cwd, "f.txt", "hello");
    await expect(editFile(cwd, "f.txt", "goodbye", "hi")).rejects.toThrow(ToolError);
  });

  it("throws when old_string is ambiguous without replace_all", async () => {
    await writeFile(cwd, "f.txt", "x\nx\n");
    await expect(editFile(cwd, "f.txt", "x", "y")).rejects.toThrow(ToolError);
  });

  it("replaces every match when replace_all is set", async () => {
    await writeFile(cwd, "f.txt", "x\nx\n");
    await editFile(cwd, "f.txt", "x", "y", { replaceAll: true });
    expect(await readFile(cwd, "f.txt")).toBe("y\ny\n");
  });
});

describe("globFiles", () => {
  it("matches nested files with **", async () => {
    await writeFile(cwd, "src/a.ts", "");
    await writeFile(cwd, "src/nested/b.ts", "");
    await writeFile(cwd, "README.md", "");
    const { files } = await globFiles(cwd, "src/**/*.ts");
    expect(files.sort()).toEqual(["src/a.ts", "src/nested/b.ts"]);
  });

  it("ignores node_modules and .git", async () => {
    await writeFile(cwd, "node_modules/pkg/index.ts", "");
    await writeFile(cwd, ".git/objects/foo.ts", "");
    await writeFile(cwd, "src/a.ts", "");
    const { files } = await globFiles(cwd, "**/*.ts");
    expect(files).toEqual(["src/a.ts"]);
  });
});

describe("grepFiles", () => {
  it("finds matching lines with file and line number", async () => {
    await writeFile(cwd, "a.txt", "foo\nbar\nfoobar\n");
    const { matches } = await grepFiles(cwd, "foo");
    expect(matches).toEqual([
      { file: "a.txt", line: 1, text: "foo" },
      { file: "a.txt", line: 3, text: "foobar" },
    ]);
  });

  it("scopes search by filePattern", async () => {
    await writeFile(cwd, "a.ts", "target");
    await writeFile(cwd, "a.md", "target");
    const { matches } = await grepFiles(cwd, "target", "**/*.ts");
    expect(matches).toEqual([{ file: "a.ts", line: 1, text: "target" }]);
  });
});

describe("runBash", () => {
  it("captures stdout and a zero exit code on success", async () => {
    const result = await runBash(cwd, "echo hello");
    expect(result.stdout.trim()).toBe("hello");
    expect(result.exitCode).toBe(0);
  });

  it("captures a non-zero exit code without throwing", async () => {
    const result = await runBash(cwd, "exit 3");
    expect(result.exitCode).toBe(3);
  });

  it("runs relative to the given cwd", async () => {
    await writeFile(cwd, "marker.txt", "");
    const result = await runBash(cwd, "ls");
    expect(result.stdout).toContain("marker.txt");
  });
});
