import { describe, it } from "node:test";
import assert from "node:assert";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createToolRegistry } from "../dist/tool-registry.js";
import { changedFiles } from "../dist/tools/edit-file.js";

describe("CoreCoder-compatible tools", () => {
  it("registers write_file and agent in addition to the original tool set", () => {
    const registry = createToolRegistry();
    const names = registry.list().map((tool) => tool.name).sort();

    assert.deepEqual(names, [
      "agent",
      "bash",
      "edit_file",
      "glob",
      "grep",
      "read_file",
      "write_file",
    ]);
  });

  it("write_file creates files and tracks changed paths", async () => {
    const registry = createToolRegistry();
    const tool = registry.get("write_file");
    assert.ok(tool);

    const dir = mkdtempSync(join(tmpdir(), "cycode-tools-"));
    try {
      const result = await tool.execute(
        { file_path: "nested/output.txt", content: "line one\nline two" },
        { workingDir: dir },
      );

      assert.match(result, /Wrote 2 lines/);
      assert.equal(readFileSync(join(dir, "nested", "output.txt"), "utf8"), "line one\nline two");
      assert.ok([...changedFiles].some((path) => path.endsWith("nested/output.txt")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
      changedFiles.clear();
    }
  });

  it("bash blocks dangerous recursive deletes", async () => {
    const registry = createToolRegistry();
    const bash = registry.get("bash");
    assert.ok(bash);

    const result = await bash.execute({ command: "rm -rf /" }, { workingDir: process.cwd() });

    assert.match(result, /Blocked/);
  });
});
