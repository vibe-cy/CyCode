import OpenAI from "openai";
import { AgentConfig, ChatMessage, ToolDefinition } from "./types.js";

export function createClient(config: AgentConfig): OpenAI {
  return new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
  });
}

export async function chat(
  client: OpenAI,
  model: string,
  messages: ChatMessage[],
  tools?: ToolDefinition[]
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
  onDelta?: (delta: string) => void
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

  try {
    for await (const chunk of stream) {
      const c = chunk.choices?.[0];
      if (c?.delta?.content) {
        fullContent += c.delta.content;
        onDelta?.(c.delta.content);
      }
      if (c?.delta?.tool_calls) {
        for (const tc of c.delta.tool_calls) {
          const idx = tc.index;
          while (toolCalls.length <= idx) {
            toolCalls.push({ id: "", type: "function", function: { name: "", arguments: "" } });
          }
          if (tc.id) toolCalls[idx].id += tc.id;
          if (tc.function?.name) toolCalls[idx].function.name += tc.function.name;
          if (tc.function?.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
        }
      }
      if (c?.finish_reason) {
        finishReason = c.finish_reason;
      }
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!fullContent && !finishReason && !toolCalls.length) {
      throw new Error(`Stream error: ${msg}`);
    }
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
