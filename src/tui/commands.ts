import { estimateTokens } from "../context.js";
import type { AgentConfig } from "../types.js";

export type TuiCommandTone = "info" | "success" | "warning" | "error" | "exit";

export interface TuiCommandResult {
  message: string;
  tone: TuiCommandTone;
}

export interface TuiCommandRuntime {
  config: Pick<AgentConfig, "model">;
  agent: {
    messages: unknown[];
    reset(): void;
    llm: {
      model: string;
      totalPromptTokens: number;
      totalCompletionTokens: number;
      estimatedCost: number | null;
    };
    context: {
      maybeCompress(messages: unknown[], llm?: unknown): Promise<boolean>;
    };
  };
  changedFiles: Set<string>;
  saveSession(messages: unknown[], model: string): string;
  listSessions(): Array<{ id: string; model: string; saved_at: string; preview: string }>;
}

export async function handleTuiCommand(input: string, runtime: TuiCommandRuntime): Promise<TuiCommandResult | null> {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();

  if (!trimmed.startsWith("/") && !["quit", "exit"].includes(lower)) return null;

  if (["quit", "exit", "/quit", "/exit"].includes(lower)) {
    return { tone: "exit", message: "Bye!" };
  }

  if (trimmed === "/help") {
    return {
      tone: "info",
      message:
        "Commands: /help, /reset, /model, /model <name>, /tokens, /compact, /diff, /save, /sessions, /quit",
    };
  }

  if (trimmed === "/reset") {
    runtime.agent.reset();
    return { tone: "success", message: "Conversation reset." };
  }

  if (trimmed === "/tokens") {
    const promptTokens = runtime.agent.llm.totalPromptTokens;
    const completionTokens = runtime.agent.llm.totalCompletionTokens;
    let message = `${promptTokens} prompt + ${completionTokens} completion = ${promptTokens + completionTokens} total`;
    const cost = runtime.agent.llm.estimatedCost;
    if (cost !== null) message += ` (~$${cost.toFixed(4)})`;
    return { tone: "info", message };
  }

  if (trimmed === "/model" || trimmed.startsWith("/model ")) {
    const model = trimmed.startsWith("/model ") ? trimmed.slice(7).trim() : "";
    if (!model) return { tone: "info", message: `Current model: ${runtime.agent.llm.model}` };
    runtime.agent.llm.model = model;
    runtime.config.model = model;
    return { tone: "success", message: `Switched to ${model}` };
  }

  if (trimmed === "/compact") {
    const before = estimateTokens(runtime.agent.messages as never);
    const compressed = await runtime.agent.context.maybeCompress(runtime.agent.messages, runtime.agent.llm);
    const after = estimateTokens(runtime.agent.messages as never);
    return {
      tone: compressed ? "success" : "info",
      message: compressed
        ? `Compressed: ${before} -> ${after} tokens (${runtime.agent.messages.length} messages)`
        : `Nothing to compress (${before} tokens, ${runtime.agent.messages.length} messages)`,
    };
  }

  if (trimmed === "/diff") {
    if (runtime.changedFiles.size === 0) return { tone: "info", message: "No files modified this session." };
    const files = [...runtime.changedFiles].sort().join("\n");
    return { tone: "info", message: `Files modified this session (${runtime.changedFiles.size}):\n${files}` };
  }

  if (trimmed === "/save") {
    const sessionId = runtime.saveSession(runtime.agent.messages, runtime.agent.llm.model);
    return { tone: "success", message: `Session saved: ${sessionId}\nResume with: cycode -r ${sessionId}` };
  }

  if (trimmed === "/sessions") {
    const sessions = runtime.listSessions();
    if (!sessions.length) return { tone: "info", message: "No saved sessions." };
    return {
      tone: "info",
      message: sessions.map((session) => `${session.id} (${session.model}, ${session.saved_at}) ${session.preview}`).join("\n"),
    };
  }

  return { tone: "warning", message: `Unknown command: ${trimmed}` };
}
