#!/usr/bin/env node

import { Command } from "commander";
import { loadConfig } from "./config.js";
import { createToolRegistry } from "./tool-registry.js";
import { Agent } from "./agent.js";
import { startRepl } from "./repl.js";
import { loadSession } from "./session.js";
import chalk from "chalk";
import dotenv from "dotenv";

dotenv.config();

const program = new Command();

program
  .name("cycode")
  .description("Minimal AI coding agent with OpenAI-compatible API")
  .version("0.1.0")
  .option("-m, --message <text>", "One-shot message (skip REPL)")
  .option("-p, --prompt <text>", "One-shot prompt (alias for --message)")
  .option("-r, --resume <id>", "Resume a saved session")
  .option("-d, --dir <path>", "Working directory", process.cwd())
  .option("--model <name>", "Model to use")
  .option("--base-url <url>", "API base URL")
  .option("--api-key <key>", "API key")
  .parse();

const opts = program.opts();

async function main() {
  try {
    const config = loadConfig({
      workingDir: opts.dir,
      ...(opts.model && { model: opts.model }),
      ...(opts.baseUrl && { baseUrl: opts.baseUrl }),
      ...(opts.apiKey && { apiKey: opts.apiKey }),
    });

    const registry = createToolRegistry(config);
    const agent = new Agent(config, registry);
    const prompt = opts.prompt || opts.message;

    if (opts.resume) {
      const loaded = loadSession(opts.resume);
      if (!loaded) {
        process.stderr.write(chalk.red(`Session '${opts.resume}' not found.\n`));
        process.exit(1);
      }
      agent.messages = loaded[0];
      if (!opts.model) {
        agent.llm.model = loaded[1];
        config.model = loaded[1];
      }
      process.stdout.write(chalk.green(`Resumed session: ${opts.resume} (model: ${agent.llm.model})\n`));
    }

    if (prompt) {
      const response = await agent.run(prompt, (delta) => {
        process.stdout.write(delta);
      });
      process.stdout.write("\n");
    } else {
      await startRepl(agent, config);
    }
  } catch (e: unknown) {
    process.stderr.write(chalk.red(`Error: ${e instanceof Error ? e.message : String(e)}\n`));
    process.exit(1);
  }
}

main();
