import { describe, it } from "node:test";
import assert from "node:assert";

import { ContextManager, estimateTokens } from "../dist/context.js";

describe("ContextManager", () => {
  it("estimates tokens from message content and tool calls", () => {
    const tokens = estimateTokens([
      { role: "user", content: "hello world" },
      {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "read_file", arguments: "{\"file_path\":\"src/agent.ts\"}" },
          },
        ],
      },
    ]);

    assert.ok(tokens > 0);
  });

  it("snips long tool output when context exceeds the first threshold", async () => {
    const manager = new ContextManager(100);
    const messages = [
      { role: "user", content: "summarize command output" },
      { role: "tool", content: Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n") },
    ];

    const compressed = await manager.maybeCompress(messages);

    assert.equal(compressed, true);
    assert.match(messages[1].content, /snipped to save context/);
  });
});
