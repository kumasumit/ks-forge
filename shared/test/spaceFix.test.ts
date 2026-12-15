import { test } from "node:test";
import assert from "node:assert/strict";
import { fixSplitPathCommand, splitPathLookupWords } from "../src/lib/spaceFix.ts";

const entries = ["KS Project", "notes.txt", "My Docs", "a b c"];

// issue: FG-009
test("FG-009 joins split words into the existing name and quotes it for the shell", () => {
  assert.equal(fixSplitPathCommand("cd KS Project", entries, "posix"), 'cd "KS Project"');
  assert.equal(fixSplitPathCommand("cd KS Project", entries, "powershell"), "cd 'KS Project'");
  assert.equal(fixSplitPathCommand("cd /d KS Project", entries, "cmd"), 'cd /d "KS Project"');
  assert.equal(fixSplitPathCommand("ls -la My  Docs", entries, "posix"), 'ls -la "My Docs"');
  assert.equal(fixSplitPathCommand("cat a b c", entries, "posix"), 'cat "a b c"');
});

test("FG-009 no hint when nothing matches or the words were already quoted", () => {
  assert.equal(fixSplitPathCommand("cd KS Other", entries, "posix"), null);
  assert.equal(fixSplitPathCommand('cd "KS Project"', entries, "posix"), null);
  assert.equal(fixSplitPathCommand("cd KS\\ Project", entries, "posix"), null);
  assert.equal(fixSplitPathCommand("cd notes.txt", entries, "posix"), null);
  assert.equal(fixSplitPathCommand("KS Project", entries, "posix"), null);
});

test("FG-009 lookup words need two or more plain arguments", () => {
  assert.deepEqual(splitPathLookupWords("cd KS Project"), ["KS", "Project"]);
  assert.deepEqual(splitPathLookupWords("cd KS"), []);
  assert.deepEqual(splitPathLookupWords('cd "KS Project"'), []);
});
