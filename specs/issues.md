---
type: Reference
title: Issues
description: The repository's issue ledger; each fixed issue is linked by its FG-NNN ID to a regression test.
tags: [issues, testing, regression, ledger]
---

# Issues

Prefix: `FG` ([Issue tracking](https://github.com/kumasumit/ks-suite/blob/main/specs/issue-tracking.md)). Newest first.

| ID | Found | Platform | Issue | Status | Fixed in | Test |
|---|---|---|---|---|---|---|
| FG-017 | 2026-12-16 00:30 | macOS | Mac builds were signed ad hoc, so every update changed the designated requirement (a cdhash) and macOS dropped the Full Disk Access and folder grants (D52) | manual | feat/d52-mac-signing | scripts/test/mac-signing.test.mjs (`// issue: FG-017`) |
| FG-016 | 2026-12-16 00:20 | macOS | Review of FG-013: no purpose strings for removable and network volumes, and the privacy bar claimed a block for `/System/Library`, `/Library`, Movies, Music and Pictures, which macOS does not block | fixed | feat/d52-mac-signing | shared/test/privacy.test.ts, scripts/test/mac-folder-access.test.mjs (`// issue: FG-016`) |
| FG-015 | 2026-12-15 09:10 | Desktop | The autocomplete popup was cut off at the edge of a narrow pane: it was measured before the pane existed (800 px assumed) and kept a 220 px minimum width | fixed | feat/fg-delete-confirm-folder-help | shared/test/completer.test.ts (`// issue: FG-015`) |
| FG-014 | 2026-12-15 09:05 | Windows | A PowerShell completion row for a name with a space was tagged "in double quotes" although single-quoted, and folders ended with `/` instead of `\` | fixed | feat/fg-delete-confirm-folder-help | shared/test/completer.test.ts (`// issue: FG-014`) |
| FG-013 | 2026-12-15 08:55 | macOS | A command stopped by macOS privacy protection (`ls ~/Downloads` -> "Operation not permitted") gave no hint what to do, and the app declared no folder purpose strings | fixed | feat/fg-delete-confirm-folder-help | shared/test/privacy.test.ts, scripts/test/mac-folder-access.test.mjs (`// issue: FG-013`) |
| FG-012 | 2026-12-15 08:45 | Desktop | A delete KS Forge suggested after a split path (`rm "KS Project"`) ran at once, with nothing showing what it removes, and a wrongly read target could be deleted (D51). Review: the confirmation could be bypassed by a quick Enter before the echo, an empty reading, an unread prefix such as `sudo -n`, a wrapped or chained delete classed as ordinary, Enter while the dialog was open, a paste, typed text or broadcast input with a line break, Ctrl+O, and a recursive typed delete not found by our lookup | fixed | `9978d0e`, `c282b4b` and the commit after it | shared/test/deleteGuard.test.ts, shared/test/deleteConfirm.test.ts, shared/test/settings.test.ts, shared/src-tauri/src/delete.rs (`// issue: FG-012`) |
| FG-011 | 2026-12-15 08:40 | Desktop | After a failed `grep`, `rm`, `rmdir`, `del`, `rd` or `Remove-Item` with a split path, the single "Did you mean" bar offered one reading only, although a wrong reading of a delete or a search can remove or search the wrong thing (D50) | fixed | feat/fg-delete-confirm-folder-help | shared/test/spaceFix.test.ts (`// issue: FG-011`) |
| FG-010 | 2026-12-15 08:20 | Desktop | With two split panes the second pane was half cut: the split container carried a bare `row`/`column` class, so the Settings `.row` rule (centred items, 24px gap, padding, a column direction below 600px) laid out the panes; each pane shrank to its content height and was centred, and the second terminal was fitted to a few pixels | fixed | dev | shared/test/paneLayout.test.ts (`// issue: FG-010`), scripts/selftest.mjs (required step) |
| FG-009 | 2026-12-15 07:45 | Desktop | `cd KS Project` failed in zsh (`cd: string not in pwd: KS`): autocomplete inserted file and folder names with spaces unquoted, could not continue a name typed with `\ ` or an opening quote, and nothing helped after the split command failed | fixed | dev | shared/test/completer.test.ts, shared/test/cmdLexer.test.ts, shared/test/spaceFix.test.ts, shared/src-tauri/src/complete.rs (`// issue: FG-009`) |
| FG-008 | 2026-12-15 00:05 | Windows (`AST-055`) | `fg-checks.ps1` fell back to the production KS Forge, force-killed it by path and copied, deleted and restored the production data folders (a failed restore lost the only backup) | fixed | dev | scripts/test/fg-checks-dev-only.test.mjs (`// issue: FG-008`) |
| FG-007 | 2026-12-15 00:05 | Desktop (`AST-055`) | Cargo binary and just recipe names used the Unicode-aware alphanumeric check, and an npm script or target could start with `@` | fixed | dev | shared/src-tauri/tests/recipes.rs (`// issue: FG-007`) |
| FG-006 | 2026-12-14 21:38 | Desktop (`AST-055`) | `recipes.rs` formatted arbitrary `package.json` script keys directly into recipe commands without rejecting shell metacharacters, and no AST-008 Windows check producer existed | fixed | dev | shared/src-tauri/tests/recipes.rs (`// issue: FG-006`), scripts/windows/fg-checks.ps1 |
| FG-005 | 2026-12-14 08:36 | Windows | Self-test typed cmd syntax (`&`, `> NUL`) into the default shell, so it failed on a laptop with only Windows PowerShell 5.1 | fixed | dev | shared/test/selftestCommands.test.ts |
| FG-004 | 2026-12-13 20:28 | Windows | Self-test's failing-block command ran its `cmd` loop once, not 15 times, so CI failed (`got 4` block output lines) | fixed | dev | shared/test/selftestCommands.test.ts |
| FG-003 | 2026-12-13 19:12 | Desktop | Folder tree sidebar overlapped the terminal prompt at medium 601-840 px DPI-scaled widths instead of staying docked | fixed | dev | shared/test/sidebarLayout.test.ts |
| FG-002 | 2026-12-13 19:12 | Windows | PowerShell 5.1 failed on Get-PSReadLineKeyHandler -Chord Enter during shell startup | fixed | dev | shared/src-tauri/tests/powershell_hook.rs |
| FG-001 | 2026-12-13 18:56 | Windows | DEV NSIS hook evaluated BUNDLEID at include time instead of inside macros, leaving Open in KS Forge DEV unregistered | fixed | dev | scripts/test/installer-hooks.test.mjs |
