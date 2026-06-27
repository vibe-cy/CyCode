import { mkdir, writeFile } from "fs/promises";
import { dirname, resolve } from "path";
import { Tool, ToolContext } from "../types.js";
import { changedFiles } from "./edit-file.js";

export const writeFileTool: Tool = {
  name: "write_file",
  description:
    "Create a new file or completely overwrite an existing one. For small edits to existing files, prefer edit_file.",
  parameters: {
    type: "object",
    properties: {
      file_path: { type: "string", description: "Path for the file" },
      content: { type: "string", description: "Full file content to write" },
    },
    required: ["file_path", "content"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const filePath = resolve(ctx.workingDir, String(params.file_path ?? ""));
    const content = String(params.content ?? "");

    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content, "utf8");
    changedFiles.add(filePath);

    const lineCount = content ? content.split("\n").length : 0;
    return `Wrote ${lineCount} lines to ${filePath}`;
  },
};
