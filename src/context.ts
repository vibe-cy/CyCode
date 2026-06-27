import type { ChatMessage } from "./types.js";
import type { LLM } from "./llm.js";

function approxTokens(text: string): number {
  return Math.floor(text.length / 3);
}

export function estimateTokens(messages: ChatMessage[]): number {
  let total = 0;
  for (const message of messages) {
    const content = typeof message.content === "string" ? message.content : "";
    if (content) total += approxTokens(content);

    const toolCalls = (message as { tool_calls?: unknown[] }).tool_calls;
    if (toolCalls) total += approxTokens(JSON.stringify(toolCalls));
  }
  return total;
}

export class ContextManager {
  maxTokens: number;
  private snipAt: number;
  private summarizeAt: number;
  private collapseAt: number;

  constructor(maxTokens = 128_000) {
    this.maxTokens = maxTokens;
    this.snipAt = Math.floor(maxTokens * 0.5);
    this.summarizeAt = Math.floor(maxTokens * 0.7);
    this.collapseAt = Math.floor(maxTokens * 0.9);
  }

  async maybeCompress(messages: ChatMessage[], llm?: LLM): Promise<boolean> {
    let current = estimateTokens(messages);
    let compressed = false;

    if (current > this.snipAt && snipToolOutputs(messages)) {
      compressed = true;
      current = estimateTokens(messages);
    }

    if (current > this.summarizeAt && messages.length > 10) {
      if (await this.summarizeOld(messages, llm, 8)) {
        compressed = true;
        current = estimateTokens(messages);
      }
    }

    if (current > this.collapseAt && messages.length > 4) {
      await this.hardCollapse(messages, llm);
      compressed = true;
    }

    return compressed;
  }

  private async summarizeOld(messages: ChatMessage[], llm: LLM | undefined, keepRecent: number): Promise<boolean> {
    if (messages.length <= keepRecent) return false;

    const old = messages.slice(0, -keepRecent);
    const tail = messages.slice(-keepRecent);
    const summary = await this.getSummary(old, llm);

    messages.length = 0;
    messages.push(
      { role: "user", content: `[Context compressed - conversation summary]\n${summary}` },
      { role: "assistant", content: "Got it, I have the context from our earlier conversation." },
      ...tail,
    );
    return true;
  }

  private async hardCollapse(messages: ChatMessage[], llm?: LLM): Promise<void> {
    const tail = messages.length > 4 ? messages.slice(-4) : messages.slice(-2);
    const summary = await this.getSummary(messages.slice(0, -tail.length), llm);

    messages.length = 0;
    messages.push(
      { role: "user", content: `[Hard context reset]\n${summary}` },
      { role: "assistant", content: "Context restored. Continuing from where we left off." },
      ...tail,
    );
  }

  private async getSummary(messages: ChatMessage[], llm?: LLM): Promise<string> {
    const flat = flatten(messages);

    if (llm) {
      try {
        const response = await llm.chat([
          {
            role: "system",
            content:
              "Compress this conversation into a brief summary. Preserve file paths edited, key decisions, errors, and current task state. Drop verbose output and repeated details.",
          },
          { role: "user", content: flat.slice(0, 15000) },
        ]);
        return response.content;
      } catch {
        // Fall back to local extraction.
      }
    }

    return extractKeyInfo(messages);
  }
}

function snipToolOutputs(messages: ChatMessage[]): boolean {
  let changed = false;
  for (const message of messages) {
    if (message.role !== "tool") continue;
    const content = typeof message.content === "string" ? message.content : "";
    const lines = content.split("\n");
    if (content.length <= 1500 && lines.length <= 12) continue;
    if (lines.length <= 6) continue;
    message.content =
      lines.slice(0, 3).join("\n") +
      `\n... (${lines.length} lines, snipped to save context) ...\n` +
      lines.slice(-3).join("\n");
    changed = true;
  }
  return changed;
}

function flatten(messages: ChatMessage[]): string {
  const parts: string[] = [];
  for (const message of messages) {
    const text = typeof message.content === "string" ? message.content : "";
    if (text) parts.push(`[${message.role}] ${text.slice(0, 400)}`);
  }
  return parts.join("\n");
}

function extractKeyInfo(messages: ChatMessage[]): string {
  const filesSeen = new Set<string>();
  const errors: string[] = [];

  for (const message of messages) {
    const text = typeof message.content === "string" ? message.content : "";
    for (const match of text.matchAll(/[\w./-]+\.\w{1,8}/g)) {
      filesSeen.add(match[0]);
    }
    for (const line of text.split("\n")) {
      if (/error/i.test(line)) errors.push(line.trim().slice(0, 150));
    }
  }

  const parts: string[] = [];
  if (filesSeen.size) parts.push(`Files touched: ${[...filesSeen].sort().slice(0, 20).join(", ")}`);
  if (errors.length) parts.push(`Errors seen: ${errors.slice(0, 5).join("; ")}`);
  return parts.join("\n") || "(no extractable context)";
}
