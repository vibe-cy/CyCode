import { Tool, ToolContext } from "../types.js";
import { exec } from "child_process";
import { existsSync, statSync } from "fs";
import { homedir } from "os";
import { isAbsolute, join, resolve } from "path";
import { promisify } from "util";

const execAsync = promisify(exec);
let cwd: string | null = null;

const DANGEROUS_PATTERNS: Array<[RegExp, string]> = [
  [/\brm\s+(-\w*)?-r\w*\s+(\/|~|\$HOME)/, "recursive delete on home/root"],
  [/\brm\s+(-\w*)?-rf\s/, "force recursive delete"],
  [/\bmkfs\b/, "format filesystem"],
  [/\bdd\s+.*of=\/dev\//, "raw disk write"],
  [/>\s*\/dev\/sd[a-z]/, "overwrite block device"],
  [/\bchmod\s+(-R\s+)?777\s+\//, "chmod 777 on root"],
  [/:\(\)\s*\{.*:\|:.*\}/, "fork bomb"],
  [/\bcurl\b.*\|\s*(sudo\s+)?bash/, "pipe curl to bash"],
  [/\bwget\b.*\|\s*(sudo\s+)?bash/, "pipe wget to bash"],
];

export const bashTool: Tool = {
  name: "bash",
  description: "Execute a shell command and return stdout/stderr",
  parameters: {
    type: "object",
    properties: {
      command: { type: "string", description: "Shell command to execute" },
      timeout: { type: "number", description: "Timeout in seconds (default: 120)" },
    },
    required: ["command"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const command = params.command as string;
    const timeout = Number(params.timeout ?? 120) * 1000;

    const warning = checkDangerous(command);
    if (warning) {
      return `Blocked: ${warning}\nCommand: ${command}\nIf intentional, modify the command to be more specific.`;
    }

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: cwd ?? ctx.workingDir,
        timeout,
        maxBuffer: 10 * 1024 * 1024,
      });
      updateCwd(command, cwd ?? ctx.workingDir);

      const output = [];
      if (stdout) output.push(stdout.trim());
      if (stderr) output.push("STDERR:", stderr.trim());
      return output.join("\n") || "(empty output)";
    } catch (e: unknown) {
      const err = e as { stdout?: string; stderr?: string; code?: number; signal?: string };
      const parts = [];
      if (err.stdout) parts.push(err.stdout.trim());
      if (err.stderr) parts.push("STDERR:", err.stderr.trim());
      if (err.code) parts.push(`Exit code: ${err.code}`);
      if (err.signal) parts.push(`Signal: ${err.signal}`);
      return parts.join("\n") || `Command failed: ${command}`;
    }
  },
};

function checkDangerous(command: string): string | null {
  for (const [pattern, reason] of DANGEROUS_PATTERNS) {
    if (pattern.test(command)) return reason;
  }
  return null;
}

function updateCwd(command: string, currentCwd: string): void {
  const parts = command.split("&&");
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed.startsWith("cd ")) continue;

    let target = trimmed.slice(3).trim().replace(/^['"]|['"]$/g, "");
    if (!target) continue;
    if (target.startsWith("~")) target = join(homedir(), target.slice(1));

    const next = isAbsolute(target) ? target : resolve(currentCwd, target);
    if (existsSync(next) && statSync(next).isDirectory()) cwd = next;
  }
}
