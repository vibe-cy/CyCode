import OpenAI from "openai";

export type ChatMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;
export type ToolDefinition = OpenAI.Chat.Completions.ChatCompletionTool;
export type ToolCall = OpenAI.Chat.Completions.ChatCompletionMessageToolCall;

export interface ToolResult {
  tool_call_id: string;
  output: string;
}

export interface AgentConfig {
  model: string;
  baseUrl?: string;
  apiKey: string;
  maxTurns: number;
  workingDir: string;
  maxTokens: number;
  temperature: number;
  maxContextTokens: number;
}

export interface ToolContext {
  workingDir: string;
}

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string>;
}

export interface ToolRegistry {
  list(): Tool[];
  get(name: string): Tool | undefined;
  toDefinitions(): ToolDefinition[];
  without(name: string): ToolRegistry;
}
