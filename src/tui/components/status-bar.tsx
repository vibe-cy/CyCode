import React from "react";
import { Box, Text } from "ink";
import { compactPath } from "../format.js";

interface StatusBarProps {
  model: string;
  workingDir: string;
  promptTokens: number;
  completionTokens: number;
  busy: boolean;
}

export function StatusBar({
  model,
  workingDir,
  promptTokens,
  completionTokens,
  busy,
}: StatusBarProps): React.JSX.Element {
  const cwd = compactPath(workingDir, 28);
  const totalTokens = promptTokens + completionTokens;

  return (
    <Box borderStyle="single" borderColor={busy ? "yellow" : "cyan"} paddingX={1}>
      <Text bold color="cyan">
        CyCode
      </Text>
      <Text dimColor> · </Text>
      <Text>{model}</Text>
      <Text dimColor> · </Text>
      <Text>{cwd}</Text>
      <Text dimColor> · </Text>
      <Text>{totalTokens} tokens</Text>
      <Text dimColor> · </Text>
      <Text color={busy ? "yellow" : "green"}>{busy ? "running" : "ready"}</Text>
    </Box>
  );
}
