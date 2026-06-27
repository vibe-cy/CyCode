import React from "react";
import { Box, Text } from "ink";
import type { TuiToolEvent } from "../events.js";
import { formatToolArgs } from "../format.js";

interface ToolCallRowProps {
  tool: TuiToolEvent;
}

export function ToolCallRow({ tool }: ToolCallRowProps): React.JSX.Element {
  const color = tool.status === "error" ? "red" : tool.status === "done" ? "green" : "yellow";
  const status = tool.status === "running" ? "run" : tool.status;
  const details = tool.summary || formatToolArgs(tool.name, tool.args);

  return (
    <Box flexDirection="column" marginLeft={2}>
      <Box>
        <Text color={color}>{">"}</Text>
        <Text> {tool.name}</Text>
        {details ? <Text dimColor> {details}</Text> : null}
        <Text dimColor>  {status}</Text>
      </Box>
      {tool.status === "error" && tool.outputPreview ? (
        <Box marginLeft={2}>
          <Text color="red">{tool.outputPreview}</Text>
        </Box>
      ) : null}
      {tool.status === "done" && tool.outputPreview ? (
        <Box marginLeft={2}>
          <Text dimColor>{tool.outputPreview}</Text>
        </Box>
      ) : null}
    </Box>
  );
}
