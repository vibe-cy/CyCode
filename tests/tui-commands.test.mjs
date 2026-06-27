import { describe, it } from "node:test";
import assert from "node:assert";

import { handleTuiCommand } from "../dist/tui/commands.js";

function fakeRuntime() {
  return {
    config: { model: "qwen3.6-plus" },
    agent: {
      messages: [{ role: "user", content: "hello" }],
      resetCalled: false,
      reset() {
        this.resetCalled = true;
      },
      llm: {
        model: "qwen3.6-plus",
        totalPromptTokens: 10,
        totalCompletionTokens: 5,
        estimatedCost: null,
      },
      context: {
        async maybeCompress() {
          return false;
        },
      },
    },
    changedFiles: new Set(["/tmp/a.ts"]),
    saveSession() {
      return "session_1";
    },
    listSessions() {
      return [
        {
          id: "session_1",
          model: "qwen3.6-plus",
          saved_at: "2026-06-26 10:00:00",
          preview: "hello",
        },
      ];
    },
  };
}

describe("TUI commands", () => {
  it("switches models", async () => {
    const runtime = fakeRuntime();
    const result = await handleTuiCommand("/model gpt-4o-mini", runtime);
    assert.equal(runtime.agent.llm.model, "gpt-4o-mini");
    assert.equal(runtime.config.model, "gpt-4o-mini");
    assert.equal(result.message, "Switched to gpt-4o-mini");
  });

  it("resets conversation state", async () => {
    const runtime = fakeRuntime();
    const result = await handleTuiCommand("/reset", runtime);
    assert.equal(runtime.agent.resetCalled, true);
    assert.equal(result.message, "Conversation reset.");
  });

  it("reports token usage", async () => {
    const result = await handleTuiCommand("/tokens", fakeRuntime());
    assert.match(result.message, /10 prompt \+ 5 completion = 15 total/);
  });

  it("returns null for normal user input", async () => {
    assert.equal(await handleTuiCommand("fix the tests", fakeRuntime()), null);
  });
});
