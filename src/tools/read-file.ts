import { Tool, ToolContext } from "../types.js";
import { readFile } from "fs/promises";
import { resolve } from "path";

export const readFileTool: Tool = {
  name: "read_file",
  description: "Read contents of a file with optional line range",
  parameters: {
    type: "object",
    properties: {
      file_path: { type: "string", description: "Absolute or relative path to file" },
      offset: { type: "number", description: "Starting line number (0-based)" },
      limit: { type: "number", description: "Maximum number of lines to read" },
    },
    required: ["file_path"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const filePath = resolve(ctx.workingDir, params.file_path as string);
    const offset = params.offset as number | undefined;
    const limit = params.limit as number | undefined;

    const content = await readFile(filePath, "utf-8");
    const lines = content.split("\n");

    const start = offset ?? 0;
    const end = limit ? start + limit : lines.length;
    const selected = lines.slice(start, end);

    const totalLines = lines.length;
    const showing = selected.length;

    if (totalLines > showing) {
      return `Showing lines ${start + 1}-${end} of ${totalLines}:\n${selected.join("\n")}\n... (${totalLines - end} more lines)`;
    }

    return selected.join("\n");
  },
};
