import { Tool, ToolContext } from "../types.js";
import { readFile, writeFile } from "fs/promises";
import { resolve, dirname } from "path";
import { mkdir } from "fs/promises";

export const changedFiles = new Set<string>();

function unifiedDiff(oldText: string, newText: string, filename: string): string {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const result: string[] = [];
  let i = 0;
  let j = 0;

  while (i < oldLines.length || j < newLines.length) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      i++;
      j++;
      continue;
    }

    const oldStart = i;
    const newStart = j;
    while (i < oldLines.length && (j >= newLines.length || oldLines[i] !== newLines[j])) i++;
    while (j < newLines.length && (oldStart >= oldLines.length || oldLines[oldStart] !== newLines[j])) j++;

    const oldChunk = oldLines.slice(oldStart, i);
    const newChunk = newLines.slice(newStart, j);
    if (oldChunk.length || newChunk.length) {
      result.push(`@@ -${oldStart + 1},${oldChunk.length} +${newStart + 1},${newChunk.length} @@`);
      for (const line of oldChunk) result.push(`-${line}`);
      for (const line of newChunk) result.push(`+${line}`);
    }
  }

  const body = result.join("\n") || "(no line changes)";
  const diff = `--- a/${filename}\n+++ b/${filename}\n${body}`;
  return diff.length > 3000 ? diff.slice(0, 2500) + "\n... (diff truncated)" : diff;
}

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
    changedFiles.add(filePath);

    return `Edited ${filePath}\n${unifiedDiff(content, newContent, filePath)}`;
  },
};
