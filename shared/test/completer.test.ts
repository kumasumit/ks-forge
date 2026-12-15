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

// issue: FG-009
const spaced = (line: string, shell: "posix" | "powershell" | "cmd" = "posix") =>
  buildCompletions({
    line,
    history: [],
    gitRefs: null,
    recipes: [],
    pathCandidates: [{ label: "KS Project/", insert: "KS Project/", kind: "dir" }],
    pathCommands: [],
    sshHosts: [],
    shell,
  });

test("FG-009 a folder name with a space is offered escaped and quoted on zsh/bash", () => {
  const res = spaced("cd KS");
  const forms = res.items.filter((i) => i.kind === "path");
  assert.deepEqual(forms.map((i) => i.insert), ["KS\\ Project/", '"KS Project"/']);
  assert.deepEqual(forms.map((i) => i.form), ["escaped", "quoted"]);
  assert.equal(ptyDeltaForSuggestion(res.context, forms[0]), "\\ Project/");
  assert.equal(ptyDeltaForSuggestion(res.context, forms[1]), "\x7f\x7f" + '"KS Project"/');
});

test("FG-009 PowerShell and cmd get the quoted form only", () => {
  assert.deepEqual(spaced("cd KS", "powershell").items.map((i) => i.insert), ["'KS Project/'"]);
  assert.deepEqual(spaced("cd KS", "cmd").items.map((i) => i.insert), ['"KS Project/"']);
});

test("FG-009 a token that opened a quote is completed inside it and closed", () => {
  const res = spaced('cd "KS');
  assert.deepEqual(res.items.map((i) => i.insert), ['"KS Project"/']);
  assert.equal(ptyDeltaForSuggestion(res.context, res.items[0]), ' Project"/');
  const single = spaced("cd 'KS Pro");
  assert.equal(ptyDeltaForSuggestion(single.context, single.items[0]), "ject'/");
});

test("FG-009 a half-typed escaped name still completes, and names without specials stay plain", () => {
  const res = spaced("cd KS\\ Pro");
  assert.equal(res.context.currentToken, "KS Pro");
  assert.equal(ptyDeltaForSuggestion(res.context, res.items[0]), "ject/");
  const plain = buildCompletions({ ...{ line: "cd sr", history: [], gitRefs: null, recipes: [], pathCommands: [], sshHosts: [] }, pathCandidates: [{ label: "src/", insert: "src/", kind: "dir" }] });
  assert.deepEqual(plain.items.map((i) => i.insert), ["src/"]);
});

test("FG-009 home prefix stays outside the quotes so the shell expands it", () => {
  const res = buildCompletions({
    line: "cd ~/KS",
    history: [],
    gitRefs: null,
    recipes: [],
    pathCandidates: [{ label: "KS Project/", insert: "~/KS Project/", kind: "dir" }],
    pathCommands: [],
    sshHosts: [],
  });
  assert.deepEqual(res.items.map((i) => i.insert), ["~/KS\\ Project/", '~/"KS Project"/']);
});
