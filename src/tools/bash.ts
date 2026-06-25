import { Tool, ToolContext } from "../types.js";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export const bashTool: Tool = {
  name: "bash",
  description: "Execute a shell command and return stdout/stderr",
  parameters: {
    type: "object",
    properties: {
      command: { type: "string", description: "Shell command to execute" },
    },
    required: ["command"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const command = params.command as string;
    const timeout = 30000;

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: ctx.workingDir,
        timeout,
        maxBuffer: 1024 * 1024,
      });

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
