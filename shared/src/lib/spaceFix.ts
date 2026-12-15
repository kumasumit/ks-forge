// Recovery hint for an unquoted path with spaces: `cd KS Project` makes zsh answer
// `cd: string not in pwd: KS`, bash `cd: too many arguments` and PowerShell a positional-parameter
// error. When the command failed and joining some of its plain words with spaces names an existing
// file or folder in the working directory, this returns the command with that name quoted.
// Nothing is run; the app only offers the corrected text.

import { quoteForShell, type ShellKind } from "./shellQuote.ts";

interface Word {
  start: number;
  end: number;
  plain: boolean;
  value: string;
}

const MAX_WORDS_JOINED = 6;

function words(command: string): Word[] {
  const out: Word[] = [];
  let i = 0;
  while (i < command.length) {
    if (/\s/.test(command[i])) {
      i++;
      continue;
    }
    const start = i;
    let plain = true;
    let quote = "";
    while (i < command.length && (quote || !/\s/.test(command[i]))) {
      const c = command[i];
      if (quote) {
        if (c === quote) quote = "";
      } else if (c === '"' || c === "'" || c === "\\" || c === "`") {
        plain = false;
        if (c === '"' || c === "'") quote = c;
        else i++;
      }
      i++;
    }
    const raw = command.slice(start, i);
    out.push({ start, end: i, plain: plain && !/[|&;<>$*?]/.test(raw), value: raw });
  }
  return out;
}

/**
 * Returns the corrected command line, or null when no run of two or more plain words joins to an
 * existing name. `entries` are the names (no trailing separator) in the directory the command ran in.
 */
export function fixSplitPathCommand(command: string, entries: readonly string[], shell: ShellKind): string | null {
  const ws = words(command);
  const names = new Set(entries);
  for (let first = 1; first < ws.length; first++) {
    if (!ws[first].plain || ws[first].value.startsWith("-")) continue;
    let last = first;
    while (last + 1 < ws.length && ws[last + 1].plain && last + 1 - first < MAX_WORDS_JOINED) last++;
    for (let end = last; end > first; end--) {
      const joined = command.slice(ws[first].start, ws[end].end);
      if (!/\s/.test(joined)) continue;
      const hit = [joined, joined.replace(/\s+/g, " ")].find((j) => names.has(j));
      if (hit) {
        return command.slice(0, ws[first].start) + quoteForShell(hit, shell) + command.slice(ws[end].end);
      }
    }
  }
  return null;
}

/** Plain arguments to look up in the directory (at most 6, only when two or more are side by side). */
export function splitPathLookupWords(command: string): string[] {
  const ws = words(command).slice(1);
  const plain = ws.filter((w) => w.plain && !w.value.startsWith("-")).map((w) => w.value);
  return plain.length >= 2 ? [...new Set(plain)].slice(0, MAX_WORDS_JOINED) : [];
}
