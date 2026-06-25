import { Tool, ToolContext } from "../types.js";
import { glob } from "glob";
import { resolve, relative } from "path";

export const globTool: Tool = {
  name: "glob",
  description: "Find files matching a glob pattern",
  parameters: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "Glob pattern (e.g. '**/*.ts')" },
      path: { type: "string", description: "Directory to search in (default: current dir)" },
    },
    required: ["pattern"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const pattern = params.pattern as string;
    const searchPath = resolve(ctx.workingDir, (params.path as string) || ".");

    const files = await glob(pattern, {
      cwd: searchPath,
      nodir: true,
      absolute: false,
    });

    if (files.length === 0) {
      return "(no files matched)";
    }

    const sorted = files.sort();
    const lines = sorted.map((f) => relative(ctx.workingDir, resolve(searchPath, f)));
    return `Found ${lines.length} file(s):\n${lines.join("\n")}`;
  },
};
