import { createInterface } from "readline/promises";
import { stdin as input, stdout as output } from "process";
import { Agent } from "./agent.js";
import { AgentConfig } from "./types.js";
import { estimateTokens } from "./context.js";
import { listSessions, saveSession } from "./session.js";
import { changedFiles } from "./tools/edit-file.js";
import chalk from "chalk";

function brief(args: Record<string, unknown>, maxLen = 80): string {
  const text = Object.entries(args)
    .map(([key, value]) => `${key}=${JSON.stringify(value).slice(0, 40)}`)
    .join(", ");
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}

function showHelp(): void {
  process.stdout.write(chalk.bold("\nCommands:\n"));
  process.stdout.write("  /help          Show this help\n");
  process.stdout.write("  /reset         Clear conversation history\n");
  process.stdout.write("  /model         Show current model\n");
  process.stdout.write("  /model <name>  Switch model mid-conversation\n");
  process.stdout.write("  /tokens        Show token usage\n");
  process.stdout.write("  /compact       Compress conversation context\n");
  process.stdout.write("  /diff          Show files modified this session\n");
  process.stdout.write("  /save          Save session to disk\n");
  process.stdout.write("  /sessions      List saved sessions\n");
  process.stdout.write("  quit           Exit CyCode\n\n");
}

export async function startRepl(agent: Agent, config: AgentConfig): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    await startTextRepl(agent, config);
    return;
  }

  try {
    const { runTui } = await import("./tui/run.js");
    await runTui(agent, config);
  } catch (error) {
    process.stderr.write(
      chalk.yellow(
        `Ink TUI unavailable, falling back to text REPL: ${error instanceof Error ? error.message : String(error)}\n`,
      ),
    );
    await startTextRepl(agent, config);
  }
}

async function startTextRepl(agent: Agent, config: AgentConfig): Promise<void> {
  process.stdout.write(
    chalk.bold.blue(
      `\nCyCode AI Coding Agent\nModel: ${chalk.cyan(config.model)}` +
        (config.baseUrl ? `  Base: ${chalk.dim(config.baseUrl)}` : "") +
        "\nType /help for commands, Ctrl+C to cancel, quit to exit.\n\n",
    ),
  );

  const rl = createInterface({ input, output, terminal: true });

  while (true) {
    let userInput: string;
    try {
      const first = await rl.question(chalk.green("cycode> "));
      if (first.trim() === "") continue;

      if (first.trim().endsWith("\\")) {
        const lines = [first.trim().slice(0, -1)];
        while (true) {
          const more = await rl.question(chalk.dim("...  "));
          if (more.trim() === "") break;
          lines.push(more.trim().endsWith("\\") ? more.trim().slice(0, -1) : more);
          if (!more.trim().endsWith("\\")) break;
        }
        userInput = lines.join("\n").trim();
      } else {
        userInput = first.trim();
      }
    } catch {
      process.stdout.write("\nBye!\n");
      break;
    }

    const lower = userInput.toLowerCase();
    if (["quit", "exit", "/quit", "/exit"].includes(lower)) break;

    if (userInput === "/help") {
      showHelp();
      continue;
    }
    if (userInput === "/reset") {
      agent.reset();
      process.stdout.write(chalk.yellow("Conversation reset.\n"));
      continue;
    }
    if (userInput === "/tokens") {
      const promptTokens = agent.llm.totalPromptTokens;
      const completionTokens = agent.llm.totalCompletionTokens;
      let line = `Tokens: ${chalk.cyan(String(promptTokens))} prompt + ${chalk.cyan(String(completionTokens))} completion = ${chalk.bold(String(promptTokens + completionTokens))} total`;
      const cost = agent.llm.estimatedCost;
      if (cost !== null) line += `  (~$${cost.toFixed(4)})`;
      process.stdout.write(`${line}\n`);
      continue;
    }
    if (userInput === "/model" || userInput.startsWith("/model ")) {
      const newModel = userInput.startsWith("/model ") ? userInput.slice(7).trim() : "";
      if (newModel) {
        agent.llm.model = newModel;
        config.model = newModel;
        process.stdout.write(`Switched to ${chalk.cyan(newModel)}\n`);
      } else {
        process.stdout.write(`Current model: ${chalk.cyan(agent.llm.model)}\n`);
      }
      continue;
    }
    if (userInput === "/compact") {
      const before = estimateTokens(agent.messages);
      const compressed = await agent.context.maybeCompress(agent.messages, agent.llm);
      const after = estimateTokens(agent.messages);
      const message = compressed
        ? `Compressed: ${before} -> ${after} tokens (${agent.messages.length} messages)`
        : `Nothing to compress (${before} tokens, ${agent.messages.length} messages)`;
      process.stdout.write(`${compressed ? chalk.green(message) : chalk.dim(message)}\n`);
      continue;
    }
    if (userInput === "/save") {
      const sessionId = saveSession(agent.messages, agent.llm.model);
      process.stdout.write(chalk.green(`Session saved: ${sessionId}\n`));
      process.stdout.write(`Resume with: cycode -r ${sessionId}\n`);
      continue;
    }
    if (userInput === "/diff") {
      if (changedFiles.size === 0) {
        process.stdout.write(chalk.dim("No files modified this session.\n"));
      } else {
        process.stdout.write(chalk.bold(`Files modified this session (${changedFiles.size}):\n`));
        for (const file of [...changedFiles].sort()) process.stdout.write(`  ${chalk.cyan(file)}\n`);
      }
      continue;
    }
    if (userInput === "/sessions") {
      const sessions = listSessions();
      if (!sessions.length) {
        process.stdout.write(chalk.dim("No saved sessions.\n"));
      } else {
        for (const session of sessions) {
          process.stdout.write(`  ${chalk.cyan(session.id)} (${session.model}, ${session.saved_at}) ${session.preview}\n`);
        }
      }
      continue;
    }

    let streamed = false;
    try {
      const response = await agent.run(
        userInput,
        (delta) => {
          streamed = true;
          process.stdout.write(delta);
        },
        (name, args) => process.stdout.write(chalk.dim(`\n> ${name}(${brief(args)})\n`)),
      );
      process.stdout.write(streamed ? "\n\n" : `${response}\n\n`);
    } catch (error) {
      process.stdout.write(chalk.red(`Error: ${error instanceof Error ? error.message : String(error)}\n\n`));
    }
  }

  rl.close();
}
