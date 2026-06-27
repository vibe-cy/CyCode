import React from "react";
import { Box, Text } from "ink";
import type { TuiTranscriptItem, TuiMessage } from "../events.js";
import { ToolCallRow } from "./tool-call-row.js";

interface MessageListProps {
  items: TuiTranscriptItem[];
}

export function MessageList({ items }: MessageListProps): React.JSX.Element {
  const visibleItems = items.slice(-80);

  if (visibleItems.length === 0) {
    return (
      <Box flexDirection="column" paddingX={1} paddingY={1}>
        <Text dimColor>Type a task, or /help for commands.</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingX={1} paddingY={1}>
      {visibleItems.map((item) =>
        item.type === "tool" ? (
          <ToolCallRow key={`tool-${item.tool.id}`} tool={item.tool} />
        ) : (
          <MessageBlock key={`message-${item.message.id}`} message={item.message} />
        ),
      )}
    </Box>
  );
}

function MessageBlock({ message }: { message: TuiMessage }): React.JSX.Element {
  const label = message.role === "user" ? "You" : message.role === "assistant" ? "CyCode" : "System";
  let color: "cyan" | "green" | "yellow" | "red" = "cyan";
  if (message.role === "user") color = "green";
  if (message.role === "system") color = toneColor(message.tone);

  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text bold color={color}>
        {label}
      </Text>
      <Text color={message.role === "system" ? color : undefined}>{message.content || " "}</Text>
    </Box>
  );
}

function toneColor(tone: "info" | "success" | "warning" | "error" | undefined): "cyan" | "green" | "yellow" | "red" {
  if (tone === "success") return "green";
  if (tone === "warning") return "yellow";
  if (tone === "error") return "red";
  return "cyan";
}
