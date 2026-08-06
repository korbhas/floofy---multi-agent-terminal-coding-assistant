import { describe, expect, it, vi } from "vitest";
import { PermissionDeniedError, PermissionManager } from "../src/permissions.js";

describe("PermissionManager", () => {
  it("never prompts for read-only tools", async () => {
    const prompt = vi.fn();
    const pm = new PermissionManager("default", prompt);
    await pm.check("read_file", "read a.txt");
    await pm.check("glob", "src/**/*.ts");
    await pm.check("grep", "TODO");
    expect(prompt).not.toHaveBeenCalled();
  });

  it("default mode prompts for write/edit/bash and honors the answer", async () => {
    const prompt = vi.fn().mockResolvedValue(true);
    const pm = new PermissionManager("default", prompt);
    await pm.check("write_file", "write a.txt");
    expect(prompt).toHaveBeenCalledWith({ toolName: "write_file", description: "write a.txt" });
  });

  it("default mode throws PermissionDeniedError when the user declines", async () => {
    const prompt = vi.fn().mockResolvedValue(false);
    const pm = new PermissionManager("default", prompt);
    await expect(pm.check("bash", "rm -rf /")).rejects.toThrow(PermissionDeniedError);
  });

  it("acceptEdits auto-approves write/edit but still prompts for bash", async () => {
    const prompt = vi.fn().mockResolvedValue(true);
    const pm = new PermissionManager("acceptEdits", prompt);
    await pm.check("write_file", "write a.txt");
    await pm.check("edit_file", "edit a.txt");
    expect(prompt).not.toHaveBeenCalled();

    await pm.check("bash", "ls");
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it("bypassPermissions never prompts", async () => {
    const prompt = vi.fn();
    const pm = new PermissionManager("bypassPermissions", prompt);
    await pm.check("write_file", "write a.txt");
    await pm.check("bash", "rm -rf /");
    expect(prompt).not.toHaveBeenCalled();
  });
});
