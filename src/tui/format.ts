import { basename } from "path";

export function formatToolArgs(name: string, args: Record<string, unknown>): string {
  if (typeof args.file_path === "string") return args.file_path;
  if (typeof args.path === "string") return args.path;
  if (typeof args.command === "string") return args.command;
  if (typeof args.pattern === "string") return args.pattern;
  if (typeof args.task === "string") return truncate(args.task, 80);

  const pairs = Object.entries(args)
    .slice(0, 3)
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`);
  return truncate(pairs.join(", ") || name, 90);
}

export function previewToolOutput(output: string, maxLen = 96): string {
  const first = output
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean);
  return truncate(first || "(empty output)", maxLen);
}

export function compactPath(path: string, maxLen: number): string {
  if (path.length <= maxLen) return path;
  const parts = path.split("/").filter(Boolean);
  const tail = parts.slice(-2).join("/");
  if (tail.length + 4 <= maxLen) return `.../${tail}`;
  return `.../${basename(path)}`;
}

export function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3))}...`;
}
