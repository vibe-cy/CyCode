import { describe, it } from "node:test";
import assert from "node:assert";

import { compactPath, formatToolArgs, previewToolOutput } from "../dist/tui/format.js";

describe("TUI formatting", () => {
  it("formats key tool arguments without dumping large JSON", () => {
    assert.equal(formatToolArgs("read_file", { file_path: "src/agent.ts", limit: 2000 }), "src/agent.ts");
    assert.equal(formatToolArgs("bash", { command: "npm test -- --runInBand" }), "npm test -- --runInBand");
  });

  it("previews first useful output line and truncates long output", () => {
    const preview = previewToolOutput("\n\nfirst line\n" + "x".repeat(200));
    assert.match(preview, /^first line/);
    assert.ok(preview.length <= 100);
  });

  it("compacts paths for narrow status bars", () => {
    assert.equal(compactPath("/Users/spring/Desktop/workspace/CyCode", 22), ".../workspace/CyCode");
  });
});
