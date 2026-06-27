import React, { useCallback, useMemo, useState } from "react";
import { Box, Text, useApp } from "ink";
import type { Agent, ToolLifecycleEvent } from "../agent.js";
import type { AgentConfig } from "../types.js";
import { listSessions, saveSession } from "../session.js";
import { changedFiles } from "../tools/edit-file.js";
import { handleTuiCommand } from "./commands.js";
import type { TuiMessage, TuiTranscriptItem, TuiToolEvent } from "./events.js";
import { MessageList } from "./components/message-list.js";
import { PromptInput } from "./components/prompt-input.js";
import { StatusBar } from "./components/status-bar.js";

interface AppProps {
  agent: Agent;
  config: AgentConfig;
}

export function App({ agent, config }: AppProps): React.JSX.Element {
  const { exit } = useApp();
  const [items, setItems] = useState<TuiTranscriptItem[]>([]);
  const [busy, setBusy] = useState(false);

  const runtime = useMemo(
    () => ({
      config,
      agent,
      changedFiles,
      saveSession,
      listSessions,
    }),
    [agent, config],
  );

  const addMessage = useCallback((message: TuiMessageWithoutId): string => {
    const id = nextId(message.role);
    setItems((current) => [...current, { type: "message", message: { id, ...message } }]);
    return id;
  }, []);

  const updateAssistant = useCallback((id: string, updater: (message: TuiMessage) => TuiMessage): void => {
    setItems((current) =>
      current.map((item) =>
        item.type === "message" && item.message.id === id ? { ...item, message: updater(item.message) } : item,
      ),
    );
  }, []);

  const upsertTool = useCallback((event: ToolLifecycleEvent): void => {
    const tool: TuiToolEvent = event;
    setItems((current) => {
      const index = current.findIndex((item) => item.type === "tool" && item.tool.id === tool.id);
      if (index === -1) return [...current, { type: "tool", tool }];

      const copy = [...current];
      copy[index] = { type: "tool", tool };
      return copy;
    });
  }, []);

  const submit = useCallback(
    async (input: string): Promise<void> => {
      if (busy) return;

      const command = await handleTuiCommand(input, runtime);
      if (command) {
        if (command.tone === "exit") {
          exit();
          return;
        }
        addMessage({ role: "system", content: command.message, tone: command.tone });
        return;
      }

      addMessage({ role: "user", content: input });
      const assistantId = addMessage({ role: "assistant", content: "", streaming: true });
      setBusy(true);

      try {
        let streamed = false;
        const response = await agent.run(input, {
          onToken: (token) => {
            streamed = true;
            updateAssistant(assistantId, (message) => ({ ...message, content: message.content + token }));
          },
          onToolStart: upsertTool,
          onToolDone: upsertTool,
          onToolError: upsertTool,
        });

        updateAssistant(assistantId, (message) => ({
          ...message,
          content: streamed ? message.content : response,
          streaming: false,
        }));
      } catch (error) {
        updateAssistant(assistantId, (message) => ({
          ...message,
          content: error instanceof Error ? `Error: ${error.message}` : `Error: ${String(error)}`,
          streaming: false,
        }));
      } finally {
        setBusy(false);
      }
    },
    [addMessage, agent, busy, exit, runtime, updateAssistant, upsertTool],
  );

  return (
    <Box flexDirection="column">
      <StatusBar
        model={agent.llm.model}
        workingDir={config.workingDir}
        promptTokens={agent.llm.totalPromptTokens}
        completionTokens={agent.llm.totalCompletionTokens}
        busy={busy}
      />
      <MessageList items={items} />
      {busy ? <Text dimColor>Press Ctrl+C to exit.</Text> : null}
      <PromptInput busy={busy} onSubmit={(input) => void submit(input)} />
    </Box>
  );
}

function nextId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

type TuiMessageWithoutId =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; streaming?: boolean }
  | { role: "system"; content: string; tone?: "info" | "success" | "warning" | "error" };
