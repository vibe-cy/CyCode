import { AgentConfig, Tool, ToolRegistry, ToolDefinition, ToolContext } from "./types.js";
import { readFileTool } from "./tools/read-file.js";
import { editFileTool } from "./tools/edit-file.js";
import { writeFileTool } from "./tools/write-file.js";
import { bashTool } from "./tools/bash.js";
import { grepTool } from "./tools/grep.js";
import { globTool } from "./tools/glob.js";
import { createAgentTool } from "./tools/agent.js";
import { loadConfig } from "./config.js";

function fallbackConfig(): AgentConfig {
  return loadConfig({
    apiKey:
      process.env.CYCODE_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.DEEPSEEK_API_KEY ||
      process.env.DASHSCOPE_API_KEY ||
      "placeholder",
  });
}

export function createToolRegistry(config = fallbackConfig(), excluded = new Set<string>()): ToolRegistry {
  const tools = new Map<string, Tool>();

  function register(tool: Tool) {
    if (excluded.has(tool.name)) return;
    tools.set(tool.name, tool);
  }

  register(readFileTool);
  register(editFileTool);
  register(writeFileTool);
  register(bashTool);
  register(grepTool);
  register(globTool);

  const registry: ToolRegistry = {
    list(): Tool[] {
      return Array.from(tools.values());
    },

    get(name: string): Tool | undefined {
      return tools.get(name);
    },

    toDefinitions(): ToolDefinition[] {
      return Array.from(tools.values()).map((t) => ({
        type: "function" as const,
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));
    },

    without(name: string): ToolRegistry {
      return createToolRegistry(config, new Set([...excluded, name]));
    },
  };

  register(createAgentTool(config, registry));

  return registry;
}

export async function executeTool(
  toolCall: { id?: string; function: { name: string; arguments: string } },
  registry: ToolRegistry,
  ctx: ToolContext
): Promise<{ tool_call_id: string; output: string }> {
  const tool = registry.get(toolCall.function.name);
  if (!tool) {
    return {
      tool_call_id: toolCall.id || "unknown",
      output: `Error: Unknown tool "${toolCall.function.name}"`,
    };
  }

  try {
    const args = JSON.parse(toolCall.function.arguments);
    const output = await tool.execute(args, ctx);
    return { tool_call_id: toolCall.id || "unknown", output };
  } catch (e: unknown) {
    return {
      tool_call_id: toolCall.id || "unknown",
      output: `Error: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
}
