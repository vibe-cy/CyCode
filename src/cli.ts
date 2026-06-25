#!/usr/bin/env node

import { Command } from "commander";
import { loadConfig } from "./config.js";
import { createToolRegistry } from "./tool-registry.js";
import { Agent } from "./agent.js";
import { startRepl } from "./repl.js";
import chalk from "chalk";
import dotenv from "dotenv";

dotenv.config();

const program = new Command();

program
  .name("cycode")
  .description("Minimal AI coding agent with OpenAI-compatible API")
  .version("0.1.0")
  .option("-m, --message <text>", "One-shot message (skip REPL)")
  .option("-d, --dir <path>", "Working directory", process.cwd())
  .option("--model <name>", "Model to use")
  .option("--base-url <url>", "API base URL")
  .parse();

const opts = program.opts();

async function main() {
  try {
    const config = loadConfig({
      workingDir: opts.dir,
      ...(opts.model && { model: opts.model }),
      ...(opts.baseUrl && { baseUrl: opts.baseUrl }),
    });

    const registry = createToolRegistry();
    const agent = new Agent(config, registry);

    if (opts.message) {
      const response = await agent.run(opts.message, (delta) => {
        process.stdout.write(delta);
      });
      process.stdout.write("\n");
    } else {
      await startRepl(agent);
    }
  } catch (e: unknown) {
    process.stderr.write(chalk.red(`Error: ${e instanceof Error ? e.message : String(e)}\n`));
    process.exit(1);
  }
}

main();
