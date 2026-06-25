import { Tool, ToolContext } from "../types.js";
import { readFile, writeFile } from "fs/promises";
import { resolve, dirname } from "path";
import { mkdir } from "fs/promises";

export const editFileTool: Tool = {
  name: "edit_file",
  description: "Replace text in a file. Must include at least 3 lines of context before and after the target text.",
  parameters: {
    type: "object",
    properties: {
      file_path: { type: "string", description: "Absolute or relative path to file" },
      old_string: { type: "string", description: "Exact text to replace (must match exactly including whitespace)" },
      new_string: { type: "string", description: "Replacement text" },
    },
    required: ["file_path", "old_string", "new_string"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const filePath = resolve(ctx.workingDir, params.file_path as string);
    const oldStr = params.old_string as string;
    const newStr = params.new_string as string;

    await mkdir(dirname(filePath), { recursive: true });

    let content: string;
    try {
      content = await readFile(filePath, "utf-8");
    } catch {
      content = "";
    }

    const idx = content.indexOf(oldStr);
    if (idx === -1) {
      return `Error: old_string not found in file. File content length: ${content.length} chars`;
    }

    const matches = content.split(oldStr).length - 1;
    if (matches > 1) {
      return `Error: old_string found ${matches} times. Must be unique. Provide more context.`;
    }

    const newContent = content.replace(oldStr, newStr);
    await writeFile(filePath, newContent, "utf-8");

    const added = newStr.split("\n").length - oldStr.split("\n").length;
    const sign = added >= 0 ? "+" : "";
    return `Successfully edited ${filePath} (${sign}${added} lines)`;
  },
};
