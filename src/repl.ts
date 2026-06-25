import * as readline from "readline";
import { Agent } from "./agent.js";
import chalk from "chalk";

export function startRepl(agent: Agent): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: chalk.green("cycode> "),
  });

  process.stdout.write(chalk.bold.blue("CyCode AI Coding Agent\n"));
  process.stdout.write(chalk.dim("Type your request or /quit to exit\n\n"));

  return new Promise((resolve) => {
    rl.on("line", async (line) => {
      const input = line.trim();
      if (!input) {
        rl.prompt();
        return;
      }

      if (input === "/quit" || input === "/exit") {
        rl.close();
        resolve();
        return;
      }

      if (input === "/help") {
        process.stdout.write(chalk.dim("Commands: /quit, /exit, /help\n\n"));
        rl.prompt();
        return;
      }

      try {
        process.stdout.write("\n");
        const response = await agent.run(input, (delta) => {
          process.stdout.write(delta);
        });
        process.stdout.write("\n\n");
      } catch (e: unknown) {
        process.stdout.write(chalk.red(`Error: ${e instanceof Error ? e.message : String(e)}\n\n`));
      }

      rl.prompt();
    });

    rl.on("close", () => {
      process.stdout.write("\n");
      resolve();
    });

    rl.prompt();
  });
}
