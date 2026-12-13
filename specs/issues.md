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
| FG-003 | 2026-12-13 19:12 | Desktop | Folder tree sidebar overlapped the terminal prompt at medium 601-840 px DPI-scaled widths instead of staying docked | fixed | dev | shared/test/sidebarLayout.test.ts |
| FG-002 | 2026-12-13 19:12 | Windows | PowerShell 5.1 failed on Get-PSReadLineKeyHandler -Chord Enter during shell startup | fixed | dev | shared/src-tauri/tests/powershell_hook.rs |
| FG-001 | 2026-12-13 18:56 | Windows | DEV NSIS hook evaluated BUNDLEID at include time instead of inside macros, leaving Open in KS Forge DEV unregistered | fixed | dev | scripts/test/installer-hooks.test.mjs |
