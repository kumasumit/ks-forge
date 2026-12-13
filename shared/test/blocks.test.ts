import { test } from "node:test";
import assert from "node:assert/strict";
import { findErrorLineOffset, formatDuration } from "../src/lib/blocks.ts";

test("findErrorLineOffset locates compiler, Rust, Python and test failures", () => {
  assert.equal(findErrorLineOffset(["Compiling app", "error[E0425]: cannot find value", "help: try"]), 1);
  assert.equal(findErrorLineOffset(["running 5 tests", "test auth ... FAILED"]), 1);
  assert.equal(findErrorLineOffset(["Traceback (most recent call last):", "  File \"a.py\", line 4"]), 0);
  assert.equal(findErrorLineOffset(["all good", "ok 25 passed"]), -1);
});

test("formatDuration renders ms, seconds and minutes cleanly", () => {
  assert.equal(formatDuration(85), "85 ms");
  assert.equal(formatDuration(1450), "1.5 s");
  assert.equal(formatDuration(14_200), "14 s");
  assert.equal(formatDuration(125_000), "2m 5s");
});
