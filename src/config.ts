import { AgentConfig } from "./types.js";

export function loadConfig(overrides?: Partial<AgentConfig>): AgentConfig {
  const apiKey = process.env.OPENAI_API_KEY || process.env.DASHSCOPE_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY or DASHSCOPE_API_KEY environment variable is required");
  }

  return {
    model: process.env.MODEL || "qwen3.6-plus",
    baseUrl: process.env.OPENAI_BASE_URL || process.env.DASHSCOPE_BASE_URL || "https://api.openai.com/v1",
    apiKey,
    maxTurns: parseInt(process.env.MAX_TURNS || "50", 10),
    workingDir: overrides?.workingDir || process.cwd(),
    ...overrides,
  };
}
