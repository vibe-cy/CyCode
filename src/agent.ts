import { AgentConfig, ChatMessage, ToolRegistry, ToolContext } from "./types.js";
import { LLM, ParsedToolCall } from "./llm.js";
import { executeTool } from "./tool-registry.js";
import { ContextManager } from "./context.js";
import { systemPrompt } from "./prompt.js";
import chalk from "chalk";

export interface ToolLifecycleEvent {
  id: string;
  name: string;
  args: Record<string, unknown>;
  summary: string;
  status: "running" | "done" | "error";
  outputPreview?: string;
}

export interface AgentRunEvents {
  onToken?: (token: string) => void;
  onTool?: (name: string, args: Record<string, unknown>) => void;
  onToolStart?: (event: ToolLifecycleEvent) => void;
  onToolDone?: (event: ToolLifecycleEvent) => void;
  onToolError?: (event: ToolLifecycleEvent) => void;
  renderToolProgress?: boolean;
}

export class Agent {
  llm: LLM;
  messages: ChatMessage[] = [];
  context: ContextManager;
  config: AgentConfig;
  registry: ToolRegistry;
  private ctx: ToolContext;
  private system: string;

  constructor(config: AgentConfig, registry: ToolRegistry) {
    this.config = config;
    this.registry = registry;
    this.llm = new LLM(config.model, config.apiKey, config.baseUrl, {
      temperature: config.temperature,
      max_tokens: config.maxTokens,
    });
    this.context = new ContextManager(config.maxContextTokens);
    this.ctx = { workingDir: config.workingDir };
    this.system = systemPrompt(this.registry.list(), config.workingDir);
  }

  private fullMessages(): ChatMessage[] {
    return [{ role: "system", content: this.system }, ...this.messages];
  }

  async run(
    userMessage: string,
    onDeltaOrEvents?: ((delta: string) => void) | AgentRunEvents,
    onTool?: (name: string, args: Record<string, unknown>) => void,
  ): Promise<string> {
    const events: AgentRunEvents =
      typeof onDeltaOrEvents === "function"
        ? { onToken: onDeltaOrEvents, onTool, renderToolProgress: true }
        : { renderToolProgress: false, ...onDeltaOrEvents };

    this.messages.push({ role: "user", content: userMessage });
    await this.context.maybeCompress(this.messages, this.llm);

    let turn = 0;
    let lastContent = "";

    while (turn < this.config.maxTurns) {
      turn++;
      const defs = this.registry.toDefinitions();
      const response = await this.llm.chat(this.fullMessages(), defs, events.onToken);

      if (response.content) lastContent = response.content;

      if (!response.toolCalls.length) {
        this.messages.push(this.llm.toMessage(response));
        return lastContent || "(no response)";
      }

      this.messages.push(this.llm.toMessage(response));

      const toolCalls = response.toolCalls;
      if (events.renderToolProgress) {
        process.stdout.write(
          chalk.dim(`\n  [executing ${toolCalls.length} tool call(s)${toolCalls.map((tc) => `\n    - ${tc.name}`).join("")}]\n\n`),
        );
      }

      for (const tc of toolCalls) {
        events.onTool?.(tc.name, tc.arguments);
        events.onToolStart?.(this.lifecycleEvent(tc, "running"));
      }
      const results = await Promise.all(toolCalls.map((tc) => this.executeParsedTool(tc)));

      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const toolCall = toolCalls[i];
        const output = result.output;
        const preview = output.length > 500 ? output.slice(0, 500) + "\n... (truncated)" : output;
        if (events.renderToolProgress) {
          process.stdout.write(chalk.dim(`  [tool result: ${preview.split("\n")[0]}]\n`));
        }

        const status = output.startsWith("Error:") ? "error" : "done";
        const lifecycle = this.lifecycleEvent(toolCall, status, output);
        if (status === "error") events.onToolError?.(lifecycle);
        else events.onToolDone?.(lifecycle);

        this.messages.push({
          role: "tool",
          tool_call_id: result.tool_call_id,
          content: output,
        });
      }

      await this.context.maybeCompress(this.messages, this.llm);
    }

    return lastContent || `Reached maximum turns (${this.config.maxTurns})`;
  }

  async chat(
    userMessage: string,
    opts?: {
      onToken?: (token: string) => void;
      onTool?: (name: string, args: Record<string, unknown>) => void;
    },
  ): Promise<string> {
    return this.run(userMessage, opts);
  }

  reset(): void {
    this.messages.length = 0;
  }

  private executeParsedTool(toolCall: ParsedToolCall): ReturnType<typeof executeTool> {
    return executeTool(
      {
        id: toolCall.id,
        function: {
          name: toolCall.name,
          arguments: JSON.stringify(toolCall.arguments),
        },
      },
      this.registry,
      this.ctx,
    );
  }

  private lifecycleEvent(
    toolCall: ParsedToolCall,
    status: ToolLifecycleEvent["status"],
    output?: string,
  ): ToolLifecycleEvent {
    return {
      id: toolCall.id || `${toolCall.name}-${Date.now()}`,
      name: toolCall.name,
      args: toolCall.arguments,
      summary: summarizeArgs(toolCall.name, toolCall.arguments),
      status,
      ...(output !== undefined && { outputPreview: previewOutput(output) }),
    };
  }
}

function summarizeArgs(name: string, args: Record<string, unknown>): string {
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

function previewOutput(output: string, maxLen = 96): string {
  const first = output
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean);
  return truncate(first || "(empty output)", maxLen);
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3))}...`;
}
