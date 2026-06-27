import { describe, it } from "node:test";
import assert from "node:assert";

import { Agent } from "../dist/agent.js";

function config() {
  return {
    model: "test-model",
    baseUrl: "http://127.0.0.1:9",
    apiKey: "test-key",
    maxTurns: 5,
    workingDir: process.cwd(),
    maxTokens: 4096,
    temperature: 0,
    maxContextTokens: 128000,
  };
}

function registry() {
  const tool = {
    name: "fake_tool",
    description: "Fake test tool",
    parameters: { type: "object", properties: {}, required: [] },
    async execute(params) {
      return `ok:${params.value}`;
    },
  };

  return {
    list() {
      return [tool];
    },
    get(name) {
      return name === tool.name ? tool : undefined;
    },
    toDefinitions() {
      return [
        {
          type: "function",
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        },
      ];
    },
    without() {
      return this;
    },
  };
}

describe("Agent tool lifecycle events", () => {
  it("emits tool start and done events around execution", async () => {
    const agent = new Agent(config(), registry());
    const calls = [
      {
        content: "",
        toolCalls: [{ id: "call_1", name: "fake_tool", arguments: { value: 42 } }],
        promptTokens: 0,
        completionTokens: 0,
      },
      { content: "finished", toolCalls: [], promptTokens: 0, completionTokens: 0 },
    ];
    agent.llm.chat = async () => calls.shift();
    agent.llm.toMessage = (response) => {
      const message = { role: "assistant", content: response.content || null };
      if (response.toolCalls.length) {
        message.tool_calls = response.toolCalls.map((toolCall) => ({
          id: toolCall.id,
          type: "function",
          function: { name: toolCall.name, arguments: JSON.stringify(toolCall.arguments) },
        }));
      }
      return message;
    };

    const events = [];
    const result = await agent.run("use the fake tool", {
      onToolStart: (event) => events.push(["start", event.name, event.status, event.summary]),
      onToolDone: (event) => events.push(["done", event.name, event.status, event.outputPreview]),
    });

    assert.equal(result, "finished");
    assert.deepEqual(events, [
      ["start", "fake_tool", "running", "value=42"],
      ["done", "fake_tool", "done", "ok:42"],
    ]);
  });
});
