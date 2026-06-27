import { Tool, ToolContext, ToolRegistry } from "../types.js";
import { AgentConfig } from "../types.js";

export function createAgentTool(config: AgentConfig, registry: ToolRegistry): Tool {
  return {
    name: "agent",
    description:
      "Spawn a sub-agent to handle a complex sub-task with its own context. Use this for codebase research or multi-step work that benefits from a fresh context window.",
    parameters: {
      type: "object",
      properties: {
        task: { type: "string", description: "What the sub-agent should accomplish" },
      },
      required: ["task"],
    },

    async execute(params: Record<string, unknown>, ctx: ToolContext): Promise<string> {
      const task = String(params.task ?? "");
      if (!task) return "Error: task is required";

      const childConfig = { ...config, workingDir: ctx.workingDir, maxTurns: Math.min(config.maxTurns, 20) };
      const childRegistry = registry.without("agent");
      const { Agent } = await import("../agent.js");
      const subAgent = new Agent(childConfig, childRegistry);

      try {
        let result = await subAgent.run(task);
        if (result.length > 5000) {
          result = result.slice(0, 4500) + "\n... (sub-agent output truncated)";
        }
        return `[Sub-agent completed]\n${result}`;
      } catch (error) {
        return `Sub-agent error: ${error instanceof Error ? error.message : String(error)}`;
      }
    },
  };
}
