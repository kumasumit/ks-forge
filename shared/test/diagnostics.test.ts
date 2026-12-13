import { test } from "node:test";
import assert from "node:assert/strict";
import { extractDiagnosticLinks, resolveDiagnosticPath } from "../src/lib/diagnostics.ts";

test("extractDiagnosticLinks parses Rust, TypeScript, Python and Windows diagnostics", () => {
  const rust = extractDiagnosticLinks("   --> src/fs_tree.rs:178:46");
  assert.equal(rust.length, 1);
  assert.equal(rust[0].path, "src/fs_tree.rs");
  assert.equal(rust[0].line, 178);
  assert.equal(rust[0].col, 46);

  const py = extractDiagnosticLinks('  File "/Users/dev/app/main.py", line 42, in run');
  assert.equal(py.length, 1);
  assert.equal(py[0].path, "/Users/dev/app/main.py");
  assert.equal(py[0].line, 42);

  const msvc = extractDiagnosticLinks("C:\\code\\app\\main.cpp(88,5): error C2065");
  assert.equal(msvc.length, 1);
  assert.equal(msvc[0].path, "C:\\code\\app\\main.cpp");
  assert.equal(msvc[0].line, 88);
  assert.equal(msvc[0].col, 5);

  // URLs are ignored by diagnostic extractor.
  assert.equal(extractDiagnosticLinks("see https://example.com:8080/docs").length, 0);
});

test("resolveDiagnosticPath joins relative paths with block CWD", () => {
  assert.equal(resolveDiagnosticPath("/repo/shared", "./src/App.tsx"), "/repo/shared/src/App.tsx");
  assert.equal(resolveDiagnosticPath("C:\\repo", "src/main.rs"), "C:\\repo\\src\\main.rs");
  assert.equal(resolveDiagnosticPath("/repo", "/abs/file.ts"), "/abs/file.ts");
});
