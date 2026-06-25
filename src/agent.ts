import OpenAI from "openai";
import { AgentConfig, ChatMessage, ToolRegistry, ToolContext } from "./types.js";
import { createClient, chatStream } from "./llm.js";
import { executeTool } from "./tool-registry.js";
import chalk from "chalk";

const SYSTEM_PROMPT = `You are a coding agent operating in a sandbox environment. You have access to tools for reading files, editing files, running shell commands, and searching code.

Rules:
- Always read a file before editing it
- Make minimal, focused changes
- Verify your work by running tests or linting when appropriate
- When creating new files, ensure parent directories exist
- Report errors clearly and suggest next steps
- Think step by step before taking action`;

export class Agent {
  private client: OpenAI;
  private config: AgentConfig;
  private registry: ToolRegistry;
  private ctx: ToolContext;

  constructor(config: AgentConfig, registry: ToolRegistry) {
    this.config = config;
    this.registry = registry;
    this.client = createClient(config);
    this.ctx = { workingDir: config.workingDir };
  }

  async run(userMessage: string, onDelta?: (delta: string) => void): Promise<string> {
    const messages: ChatMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userMessage },
    ];

    let turn = 0;
    let lastContent = "";

    while (turn < this.config.maxTurns) {
      turn++;
      const defs = this.registry.toDefinitions();
      const response = await chatStream(this.client, this.config.model, messages, defs, onDelta);

      const choice = response.choices[0];
      const assistantMsg = choice.message;

      if (assistantMsg.content) {
        lastContent = assistantMsg.content;
      }

      if (!choice.message.tool_calls?.length) {
        return lastContent || "(no response)";
      }

      messages.push(assistantMsg as ChatMessage);

      const toolCalls = choice.message.tool_calls;
      process.stdout.write(chalk.dim(`\n  [executing ${toolCalls.length} tool call(s)${toolCalls.map((tc) => `\n    - ${tc.function.name}`).join("")}]\n\n`));

      const results = await Promise.all(
        toolCalls.map((tc) => executeTool(tc, this.registry, this.ctx))
      );

      for (const result of results) {
        const output = result.output;
        const preview = output.length > 500 ? output.slice(0, 500) + "\n... (truncated)" : output;
        process.stdout.write(chalk.dim(`  [tool result: ${preview.split("\n")[0]}]\n`));

        messages.push({
          role: "tool",
          tool_call_id: result.tool_call_id,
          content: output,
        });
      }
    }

    return lastContent || `Reached maximum turns (${this.config.maxTurns})`;
  }
}
