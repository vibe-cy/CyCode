import { Tool, ToolContext } from "../types.js";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export const grepTool: Tool = {
  name: "grep",
  description: "Search file contents using regex pattern",
  parameters: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "Regex pattern to search for" },
      path: { type: "string", description: "File or directory to search in (default: current dir)" },
      glob: { type: "string", description: "File pattern filter (e.g. '*.ts')" },
      limit: { type: "number", description: "Maximum number of results (default: 50)" },
    },
    required: ["pattern"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const pattern = params.pattern as string;
    const searchPath = (params.path as string) || ctx.workingDir;
    const glob = params.glob as string | undefined;
    const limit = (params.limit as number) || 50;

    let cmd = `grep -rn --include='*' '${pattern.replace(/'/g, "'\\''")}' '${searchPath}'`;
    if (glob) {
      cmd = `grep -rn --include='${glob}' '${pattern.replace(/'/g, "'\\''")}' '${searchPath}'`;
    }

    try {
      const { stdout } = await execAsync(cmd, { timeout: 15000, maxBuffer: 1024 * 1024 });
      const lines = stdout.trim().split("\n").filter(Boolean);
      const truncated = lines.slice(0, limit);
      const result = truncated.join("\n");

      if (lines.length > limit) {
        return `${result}\n... (${lines.length - limit} more matches, use limit to see all)`;
      }
      return result || "(no matches)";
    } catch {
      return "(no matches)";
    }
  },
};
