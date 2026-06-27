import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { join, relative, resolve } from "path";
import { Tool, ToolContext } from "../types.js";

const SKIP_DIRS = new Set([".git", "node_modules", "__pycache__", ".venv", "venv", ".tox", "dist", "build"]);

export const grepTool: Tool = {
  name: "grep",
  description: "Search file contents using regex pattern",
  parameters: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "Regex pattern to search for" },
      path: { type: "string", description: "File or directory to search in (default: current dir)" },
      include: { type: "string", description: "Only search files matching this glob (e.g. '*.ts')" },
      glob: { type: "string", description: "Alias for include" },
      limit: { type: "number", description: "Maximum number of results (default: 200)" },
    },
    required: ["pattern"],
  },

  async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const pattern = String(params.pattern ?? "");
    const searchPath = resolve(ctx.workingDir, String(params.path ?? "."));
    const include = params.include ? String(params.include) : params.glob ? String(params.glob) : undefined;
    const limit = Number(params.limit ?? 200);

    let regex: RegExp;
    try {
      regex = new RegExp(pattern);
    } catch (error) {
      return `Invalid regex: ${error instanceof Error ? error.message : String(error)}`;
    }

    if (!existsSync(searchPath)) return `Error: ${searchPath} not found`;

    const files = statSync(searchPath).isFile() ? [searchPath] : walk(searchPath, include);
    const matches: string[] = [];

    for (const filePath of files) {
      let text: string;
      try {
        text = readFileSync(filePath, "utf8");
      } catch {
        continue;
      }

      const lines = text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (!regex.test(lines[i])) continue;
        matches.push(`${relative(ctx.workingDir, filePath)}:${i + 1}: ${lines[i].trimEnd()}`);
        if (matches.length >= limit) {
          matches.push(`... (${limit} match limit reached)`);
          return matches.join("\n");
        }
      }
    }

    return matches.length ? matches.join("\n") : "(no matches)";
  },
};

function walk(root: string, include?: string): string[] {
  const results: string[] = [];

  function visit(dir: string): void {
    if (results.length >= 5000) return;

    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }

    for (const name of entries) {
      if (results.length >= 5000) break;
      const full = join(dir, name);
      let stats;
      try {
        stats = statSync(full);
      } catch {
        continue;
      }

      if (stats.isDirectory()) {
        if (!SKIP_DIRS.has(name)) visit(full);
      } else if (stats.isFile()) {
        if (include && !globToRegExp(include).test(name)) continue;
        results.push(full);
      }
    }
  }

  visit(root);
  return results;
}

function globToRegExp(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}
