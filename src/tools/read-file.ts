import { Tool, ToolContext } from "../types.js";
import { readFile, stat } from "fs/promises";
import { resolve } from "path";

export const readFileTool: Tool = {
  name: "read_file",
  description: "Read contents of a file with line numbers and optional line range",
  parameters: {
    type: "object",
    properties: {
      file_path: { type: "string", description: "Absolute or relative path to file" },
      offset: { type: "number", description: "Starting line number (1-based, default: 1)" },
      limit: { type: "number", description: "Maximum number of lines to read (default: 2000)" },
    },
    required: ["file_path"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const filePath = resolve(ctx.workingDir, params.file_path as string);
    const offset = Number(params.offset ?? 1);
    const limit = Number(params.limit ?? 2000);

    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) return `Error: ${filePath} is a directory, not a file`;
    const content = await readFile(filePath, "utf-8");
    const lines = content.split("\n");

    const start = Math.max(0, offset - 1);
    const end = start + limit;
    const selected = lines.slice(start, end);
    const numbered = selected.map((line, i) => `${start + i + 1}\t${line}`);

    const totalLines = lines.length;
    const showing = selected.length;

    if (totalLines > start + showing) {
      return `${numbered.join("\n")}\n... (${totalLines} lines total, showing ${start + 1}-${start + showing})`;
    }

    return numbered.join("\n") || "(empty file)";
  },
};
