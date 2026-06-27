import React, { useState } from "react";
import { Box, Text } from "ink";
import TextInput from "ink-text-input";

interface PromptInputProps {
  busy: boolean;
  onSubmit(input: string): void;
}

export function PromptInput({ busy, onSubmit }: PromptInputProps): React.JSX.Element {
  const [value, setValue] = useState("");
  const [lines, setLines] = useState<string[]>([]);

  function submit(input: string): void {
    if (busy) return;

    const trimmed = input.trim();
    if (!trimmed && lines.length === 0) return;

    if (trimmed.endsWith("\\")) {
      setLines((current) => [...current, trimmed.slice(0, -1)]);
      setValue("");
      return;
    }

    const fullInput = [...lines, input].join("\n").trim();
    setLines([]);
    setValue("");
    if (fullInput) onSubmit(fullInput);
  }

  return (
    <Box flexDirection="column" paddingX={1}>
      {lines.length > 0 ? <Text dimColor>{lines.length + 1} lines</Text> : null}
      <Box>
        <Text color={busy ? "yellow" : "green"}>{busy ? "..." : ">" } </Text>
        {busy ? (
          <Text dimColor>Waiting for CyCode</Text>
        ) : (
          <TextInput
            value={value}
            onChange={setValue}
            onSubmit={submit}
            placeholder="Type a task, Enter to send, /help for commands"
          />
        )}
      </Box>
    </Box>
  );
}
