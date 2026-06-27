import { existsSync } from "fs";
import { homedir } from "os";
import { join, resolve } from "path";
import dotenv from "dotenv";
import { AgentConfig } from "./types.js";

function loadDotenv(): void {
  let envPath = resolve(".env");
  if (!existsSync(envPath)) {
    let cur = process.cwd();
    const home = homedir();
    while (cur !== home && cur !== resolve(cur, "..")) {
      const candidate = join(cur, ".env");
      if (existsSync(candidate)) {
        envPath = candidate;
        break;
      }
      cur = resolve(cur, "..");
    }
  }
  dotenv.config({ path: envPath, override: false });
}

export function loadConfig(overrides?: Partial<AgentConfig>): AgentConfig {
  loadDotenv();

  const apiKey =
    overrides?.apiKey ||
    process.env.CYCODE_API_KEY ||
    process.env.OPENAI_API_KEY ||
    process.env.DEEPSEEK_API_KEY ||
    process.env.DASHSCOPE_API_KEY ||
    "";
  if (!apiKey) {
    throw new Error("Set CYCODE_API_KEY, OPENAI_API_KEY, DEEPSEEK_API_KEY, or DASHSCOPE_API_KEY");
  }

  return {
    model: process.env.CYCODE_MODEL || process.env.MODEL || "qwen3.6-plus",
    baseUrl: process.env.OPENAI_BASE_URL || process.env.CYCODE_BASE_URL || process.env.DASHSCOPE_BASE_URL,
    apiKey,
    maxTurns: parseInt(process.env.MAX_TURNS || "50", 10),
    workingDir: overrides?.workingDir || process.cwd(),
    maxTokens: parseInt(process.env.CYCODE_MAX_TOKENS || "4096", 10),
    temperature: parseFloat(process.env.CYCODE_TEMPERATURE || "0"),
    maxContextTokens: parseInt(process.env.CYCODE_MAX_CONTEXT || "128000", 10),
    ...overrides,
  };
}

export class Config {
  model: string;
  apiKey: string;
  baseUrl: string | undefined;
  maxTurns: number;
  workingDir: string;
  maxTokens: number;
  temperature: number;
  maxContextTokens: number;

  constructor(opts: Partial<AgentConfig> = {}) {
    this.model = opts.model ?? "qwen3.6-plus";
    this.apiKey = opts.apiKey ?? "";
    this.baseUrl = opts.baseUrl;
    this.maxTurns = opts.maxTurns ?? 50;
    this.workingDir = opts.workingDir ?? process.cwd();
    this.maxTokens = opts.maxTokens ?? 4096;
    this.temperature = opts.temperature ?? 0;
    this.maxContextTokens = opts.maxContextTokens ?? 128_000;
  }

  static fromEnv(overrides?: Partial<AgentConfig>): Config {
    return new Config(loadConfig(overrides));
  }

  toAgentConfig(): AgentConfig {
    return {
      model: this.model,
      apiKey: this.apiKey,
      baseUrl: this.baseUrl,
      maxTurns: this.maxTurns,
      workingDir: this.workingDir,
      maxTokens: this.maxTokens,
      temperature: this.temperature,
      maxContextTokens: this.maxContextTokens,
    };
  }
}
