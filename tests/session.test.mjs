import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { listSessions, loadSession, saveSession } from "../dist/session.js";

describe("session persistence", () => {
  it("saves, loads, lists, and sanitizes session ids inside CYCODE_HOME", () => {
    const home = mkdtempSync(join(tmpdir(), "cycode-session-"));
    const previous = process.env.CYCODE_HOME;
    process.env.CYCODE_HOME = home;
    mkdirSync(home, { recursive: true });

    try {
      const id = saveSession([{ role: "user", content: "hello" }], "test-model", "../unsafe id");
      assert.equal(id, "unsafe-id");

      const loaded = loadSession(id);
      assert.ok(loaded);
      assert.equal(loaded[1], "test-model");
      assert.equal(loaded[0][0].content, "hello");

      const sessions = listSessions();
      assert.equal(sessions.length, 1);
      assert.equal(sessions[0].id, "unsafe-id");
      assert.equal(sessions[0].preview, "hello");
    } finally {
      if (previous === undefined) delete process.env.CYCODE_HOME;
      else process.env.CYCODE_HOME = previous;
      rmSync(home, { recursive: true, force: true });
    }
  });
});
