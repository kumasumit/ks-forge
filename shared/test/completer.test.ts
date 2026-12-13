import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCompletions, ptyDeltaForSuggestion } from "../src/lib/completer.ts";

test("buildCompletions produces inline ghost text and context-aware git branches", () => {
  const res = buildCompletions({
    line: "git swi",
    history: [{ command: "git switch dev", cwd: "/repo", exitCode: 0, count: 4, lastMs: Date.now(), score: 5 }],
    gitRefs: { branches: ["dev", "main", "feat/tree"], tags: [], remotes: ["origin"], changedFiles: [] },
    recipes: [],
    pathCandidates: [],
    pathCommands: ["git", "grep"],
    sshHosts: [],
  });
  assert.equal(res.ghostSuffix, "tch dev");
  assert.ok(res.items.some((i) => i.kind === "subcommand" && i.insert === "switch"));

  const branchRes = buildCompletions({
    line: "git switch fe",
    history: [],
    gitRefs: { branches: ["dev", "main", "feat/tree"], tags: [], remotes: ["origin"], changedFiles: [] },
    recipes: [],
    pathCandidates: [],
    pathCommands: [],
    sshHosts: [],
  });
  assert.equal(branchRes.items[0].insert, "feat/tree");
  assert.equal(ptyDeltaForSuggestion(branchRes.context, branchRes.items[0]), "at/tree");
});

test("buildCompletions suggests npm scripts and computes safe suffix/backspace deltas", () => {
  const res = buildCompletions({
    line: "npm run bu",
    history: [],
    gitRefs: null,
    recipes: [{ id: "pkg:build", name: "npm: build", command: "npm run build", description: "vite build", source: "npm", cwd: "/repo" }],
    pathCandidates: [],
    pathCommands: [],
    sshHosts: [],
  });
  assert.equal(res.items[0].insert, "build");
  assert.equal(ptyDeltaForSuggestion(res.context, res.items[0]), "ild");

  const fuzzyRes = buildCompletions({
    line: "npm run bld",
    history: [],
    gitRefs: null,
    recipes: [{ id: "pkg:build", name: "npm: build", command: "npm run build", description: "vite build", source: "npm", cwd: "/repo" }],
    pathCandidates: [],
    pathCommands: [],
    sshHosts: [],
  });
  assert.equal(ptyDeltaForSuggestion(fuzzyRes.context, fuzzyRes.items[0]), "\x7f\x7f\x7fbuild");
});
