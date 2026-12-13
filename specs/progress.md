---
type: Plan
title: Progress
description: "KS Forge's checkpoint: current cycle, verified automated checks, and open items."
tags: [plan, progress]
---

# Progress

## v0.3.0 candidate — Phase 0 (Pre-Flight) + Phase 1 (Project Folder Tree & Quick Preview) + Next-Major Foundations (2026-12-13)

- **Branch reconciliation & `ks-utility` pin:** Rebased local `dev` cleanly onto `origin/dev` (linear history, 0 conflicts) and updated `ks-utility` pin to `v0.27.0` (`f895c58f`). Note: `Cargo.lock` is locked to `v0.27.0`; `shared/package-lock.json` requires running `npm install` outside sandbox before CI (`npm ci`).
- **Suite conformance:** Added `specs/issues.md` (7-column ledger, prefix `FG`), `specs/budgets.json`, `specs/progress.md`, and 9-section English & Hindi user guides (`README.md` and `README.hi.md`).
- **Phase 0 performance foundation:**
  - LRU **WebGL Context Pooling** (`webglPool.ts`, max 6 active `WebglAddon` instances across panes).
  - **PTY output micro-batching** (`pty.rs`: 0 ms latency for interactive reads `< 4 KiB`, burst coalescing up to `256 KiB` over `4 ms`).
  - `React.lazy` code-splitting for heavy overlays (`SettingsView`, `FilePreview`, `WorkflowEditor` in `App.tsx`).
- **Phase 1 Project Folder Tree View & Quick Preview:**
  - Added owner-approved Rust crates (D2) `notify` (`8.2.2`, MIT/Apache-2.0) and `ignore` (`0.4.35`, MIT/Unlicense), zero new npm packages.
  - `fs_tree.rs`: lazy single-directory reader, 500-entry pagination for large directories (`> 2,000` children), symlink-loop safety, `1 MB` text / `2 MB` image (including SVG) / binary+SHA-256 preview reader, path-traversal-safe CRUD, and platform-delegated `reveal_in_file_manager` (`desktop/mac/src/platform.rs` `open -R`, `desktop/windows/src/platform.rs` `explorer.exe /select,`).
  - `fs_search.rs`: cancellable streaming `ignore`-based fuzzy file search over Tauri `Channel` (nested `.gitignore`, skips `.git`/heavy build dirs, capped at 500 ranked hits).
  - `fs_watch.rs`: debounced (`250 ms`) `notify` watcher for root + expanded directories + `.git` and `settings.json` / `workflows.json` (zero idle polling; pauses when sidebar is closed or window unfocused).
  - `git_status.rs`: `git status --porcelain=v2 -z --branch --untracked-files=normal` parser with 5 s timeout, branch/ahead-behind metadata, and parent-folder badge propagation.
  - React UI: `virtualTree.ts` (`O(viewport)` slicing tested on 50k nodes), `syntaxTint.ts`, `FileSidebar.tsx`, `FileTree.tsx` (keyboard navigation, drag-to-terminal, hover `cd`/insert, responsive drawer `> 840 px` docked / `≤ 840 px` slide-over), `FilePreview.tsx` (line numbers, line jump, copy snippet, image/binary preview).
- **Pre-existing reconciled working tree (also verified & passing):** DEV-variant build setup (`tauri.dev.conf.json`, `icons-dev/`, Windows NSIS DEV hooks) plus initial implementations of Phase 2–4 features (Command Blocks, Diagnostics, Automated Workflows, Intelligent Autocomplete, Command Composer, Multi-Pane Search, Broadcast Input, Undo Close Tab, Named Workspaces).
- **Verified DEV device pass (`0.3.0-dev+aca21ce`, run `49117059435`, 2026-12-13 19:22 IST):**
  - **macOS (`arm64`):** `KS Forge DEV.app` (`ks-forge-dev-0.3.0-dev+aca21ce-macos-arm64.dmg`) passed `node scripts/selftest.mjs` (`KS_FORGE_SELFTEST PASS`, `renderer=webgl`, `startup-to-prompt=452ms`, `million-lines=2851ms`, `tree, workflows and autocomplete ok`).
  - **Windows 11 (`Sumit-PC` via `ssh win-test`):** `ks-forge-dev-0.3.0-dev+aca21ce-windows-x64-setup.exe` passed silent `/S` install, `HKCU:\Software\Classes\Directory\shell\KSForgeDev\command`, Uninstall registry entry `KS Forge DEV (0.3.0)`, interactive Session 1 screenshots in EN Dark (`forge-night`) and HI Light (`forge-day`) confirming `FG-001`–`FG-003` (zero PowerShell startup errors, docked folder sidebar without prompt overlap, clean Devanagari Hindi), and clean `/S` uninstall.

## Previous Production Release

- **v0.2.3** (2026-11-27, macOS + Windows Beta, `ks-utility` `v0.18.4`).
