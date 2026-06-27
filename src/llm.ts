import OpenAI from "openai";
import type { ChatCompletionCreateParamsStreaming } from "openai/resources/chat/completions.js";
import { AgentConfig, ChatMessage, ToolDefinition } from "./types.js";

export interface ParsedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LLMResponse {
  content: string;
  toolCalls: ParsedToolCall[];
  promptTokens: number;
  completionTokens: number;
}

const PRICING: Record<string, [number, number]> = {
  "gpt-4o": [2.5, 10],
  "gpt-4o-mini": [0.15, 0.6],
  "gpt-4.1": [2, 8],
  "gpt-4.1-mini": [0.4, 1.6],
  "gpt-5": [1.25, 10],
  "gpt-5-mini": [0.25, 2],
  "o4-mini": [1.1, 4.4],
  "deepseek-chat": [0.27, 1.1],
  "deepseek-reasoner": [0.55, 2.19],
  "qwen-max": [0.78, 3.9],
  "qwen3.6-plus": [0.26, 0.78],
};

export function createClient(config: AgentConfig): OpenAI {
  return new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
  });
}

export class LLM {
  model: string;
  totalPromptTokens = 0;
  totalCompletionTokens = 0;
  private client: OpenAI;
  private extra: Record<string, unknown>;

  constructor(model: string, apiKey: string, baseUrl?: string, extra: Record<string, unknown> = {}) {
    this.model = model;
    this.client = new OpenAI({ apiKey, baseURL: baseUrl });
    this.extra = extra;
  }

  get estimatedCost(): number | null {
    const pricing = PRICING[this.model];
    if (!pricing) return null;
    const [inputRate, outputRate] = pricing;
    return (
      (this.totalPromptTokens * inputRate) / 1_000_000 +
      (this.totalCompletionTokens * outputRate) / 1_000_000
    );
  }

  toMessage(response: LLMResponse): ChatMessage {
    const message: ChatMessage = {
      role: "assistant",
      content: response.content || null,
    };

    if (response.toolCalls.length > 0) {
      (message as { tool_calls?: unknown[] }).tool_calls = response.toolCalls.map((toolCall) => ({
        id: toolCall.id,
        type: "function",
        function: {
          name: toolCall.name,
          arguments: JSON.stringify(toolCall.arguments),
        },
      }));
    }

    return message;
  }

  async chat(
    messages: ChatMessage[],
    tools?: ToolDefinition[],
    onToken?: (token: string) => void,
  ): Promise<LLMResponse> {
    const baseParams = {
      model: this.model,
      messages,
      stream: true as const,
      ...this.extra,
    };
    const params: ChatCompletionCreateParamsStreaming = tools?.length
      ? { ...baseParams, tools, tool_choice: "auto" }
      : baseParams;

    let stream: AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>;
    try {
      stream = await this.callWithRetry({ ...params, stream_options: { include_usage: true } });
    } catch {
      stream = await this.callWithRetry(params);
    }

    const contentParts: string[] = [];
    const toolCallParts = new Map<number, { id: string; name: string; args: string }>();
    let promptTokens = 0;
    let completionTokens = 0;

    try {
      for await (const chunk of stream) {
        if (chunk.usage) {
          promptTokens = chunk.usage.prompt_tokens ?? 0;
          completionTokens = chunk.usage.completion_tokens ?? 0;
        }

        const choice = chunk.choices[0];
        if (!choice?.delta) continue;

        if (choice.delta.content) {
          contentParts.push(choice.delta.content);
          onToken?.(choice.delta.content);
        }

        if (choice.delta.tool_calls) {
          for (const delta of choice.delta.tool_calls) {
            const idx = delta.index ?? 0;
            if (!toolCallParts.has(idx)) {
              toolCallParts.set(idx, { id: "", name: "", args: "" });
            }
            const entry = toolCallParts.get(idx)!;
            if (delta.id) entry.id = delta.id;
            if (delta.function?.name) entry.name = delta.function.name;
            if (delta.function?.arguments) entry.args += delta.function.arguments;
          }
        }
      }
    } catch (error) {
      if (contentParts.length === 0 && toolCallParts.size === 0) throw error;
    }

    const toolCalls = [...toolCallParts.keys()]
      .sort((a, b) => a - b)
      .map((idx) => {
        const raw = toolCallParts.get(idx)!;
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(raw.args || "{}") as Record<string, unknown>;
        } catch {
          args = {};
        }
        return { id: raw.id, name: raw.name, arguments: args };
      });

    this.totalPromptTokens += promptTokens;
    this.totalCompletionTokens += completionTokens;

    return {
      content: contentParts.join(""),
      toolCalls,
      promptTokens,
      completionTokens,
    };
  }

  private async callWithRetry(
    params: ChatCompletionCreateParamsStreaming,
    maxRetries = 3,
  ): Promise<AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>> {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await this.client.chat.completions.create(params);
      } catch (error: unknown) {
        const err = error as { status?: number };
        const transient =
          err.status === 408 ||
          err.status === 429 ||
          (err.status !== undefined && err.status >= 500);
        if (transient && attempt < maxRetries - 1) {
          await sleep(2 ** attempt * 1000);
          continue;
        }
        throw error;
      }
    }
    throw new Error("LLM call failed after retries");
  }
}

export async function chat(
  client: OpenAI,
  model: string,
  messages: ChatMessage[],
  tools?: ToolDefinition[],
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  return client.chat.completions.create({
    model,
    messages,
    tools,
    tool_choice: tools?.length ? "auto" : undefined,
  });
}

export async function chatStream(
  client: OpenAI,
  model: string,
  messages: ChatMessage[],
  tools?: ToolDefinition[],
  onDelta?: (delta: string) => void,
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  const stream = await client.chat.completions.create({
    model,
    messages,
    tools,
    tool_choice: tools?.length ? "auto" : undefined,
    stream: true,
  });

  let fullContent = "";
  let finishReason: string | null = null;
  const toolCalls: { id: string; type: "function"; function: { name: string; arguments: string } }[] = [];

  for await (const chunk of stream) {
    const choice = chunk.choices?.[0];
    if (choice?.delta?.content) {
      fullContent += choice.delta.content;
      onDelta?.(choice.delta.content);
    }
    if (choice?.delta?.tool_calls) {
      for (const toolCall of choice.delta.tool_calls) {
        const idx = toolCall.index;
        while (toolCalls.length <= idx) {
          toolCalls.push({ id: "", type: "function", function: { name: "", arguments: "" } });
        }
        if (toolCall.id) toolCalls[idx].id = toolCall.id;
        if (toolCall.function?.name) toolCalls[idx].function.name += toolCall.function.name;
        if (toolCall.function?.arguments) toolCalls[idx].function.arguments += toolCall.function.arguments;
      }
    }
    if (choice?.finish_reason) finishReason = choice.finish_reason;
  }

  return {
    id: `chatcmpl-${Date.now()}`,
    model,
    object: "chat.completion",
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: fullContent || null,
          refusal: null,
          tool_calls: toolCalls.length ? toolCalls : undefined,
        },
        finish_reason: finishReason || (toolCalls.length ? "tool_calls" : "stop"),
      },
    ],
    created: Date.now(),
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
  } as OpenAI.Chat.Completions.ChatCompletion;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
