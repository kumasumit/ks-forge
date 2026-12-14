import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { failingBlockCommand } from "../src/lib/selftestCommands.ts";

// issue: FG-004
test("the failing-block command prints every numbered line before it fails", () => {
  const windows = process.platform === "win32";
  const line = failingBlockCommand(windows, "settings.json");
  const run = windows
    ? spawnSync(line, { shell: "cmd.exe", encoding: "utf8" })
    : spawnSync(line, { shell: "/bin/sh", encoding: "utf8" });
  assert.equal(run.status, 2);
  assert.equal(run.stdout.match(/selftest line \d+/g)?.length, 15);
  assert.match(run.stdout, /error: selftest block failure/);
});

// issue: FG-004
test("the Windows loop is closed before the commands that follow it", () => {
  assert.match(failingBlockCommand(true, "x"), /"\(for \/L %i in \(1,1,15\) do @echo selftest line %i\) & /);
});
