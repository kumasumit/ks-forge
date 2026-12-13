// Command-line lexer up to the terminal cursor: handles pipes (`|`, `&&`, `||`, `;`),
// env assignments (`FOO=bar`), `sudo`, quotes, and `--flag=value` tokens so the
// autocomplete engine knows whether the user is typing a command, subcommand, flag or arg.

export type CursorSlot = "command" | "subcommand" | "flag" | "flagValue" | "arg";

export interface CommandContext {
  /** Full raw input from prompt start to cursor. */
  line: string;
  /** Segment of the command after the last `|`, `&&`, `||`, or `;`. */
  segment: string;
  /** Primary executable name (e.g. "git", "cargo", "npm"), or "" if still typing it. */
  command: string;
  /** Subcommands before the current token (e.g. ["remote"] for `git remote add`). */
  subcommands: string[];
  /** Flags already present in the current command segment. */
  usedFlags: string[];
  /** Preceding flag when cursor is in `flagValue` position (e.g. "-p" or "--branch"). */
  prevFlag: string;
  /** The partial token currently being typed (may be "" right after a trailing space). */
  currentToken: string;
  /** Character length of `currentToken` in raw input (for safe PTY replacement). */
  rawTokenLength: number;
  /** Whether the cursor sits right after whitespace (starting a new token). */
  afterSpace: boolean;
  slot: CursorSlot;
}

/** Splits `line` at the last shell chain operator (`|`, `&&`, `||`, `;`) outside quotes. */
function lastSegment(line: string): string {
  let quote: string | null = null;
  let splitAt = 0;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === "\\" && quote === '"') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
    } else if (c === ";" || c === "|") {
      splitAt = i + 1;
    } else if (c === "&" && line[i + 1] === "&") {
      splitAt = i + 2;
      i++;
    }
  }
  return line.slice(splitAt);
}

interface RawToken {
  value: string;
  rawLen: number;
}

function tokenizeSegment(seg: string): { tokens: RawToken[]; afterSpace: boolean } {
  const tokens: RawToken[] = [];
  let cur = "";
  let rawLen = 0;
  let quote: string | null = null;
  let inTok = false;
  for (let i = 0; i < seg.length; i++) {
    const c = seg[i];
    if (quote) {
      rawLen++;
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < seg.length) {
        cur += seg[++i];
        rawLen++;
      } else cur += c;
    } else if (c === "'" || c === '"') {
      quote = c;
      inTok = true;
      rawLen++;
    } else if (/\s/.test(c)) {
      if (inTok) {
        tokens.push({ value: cur, rawLen });
        cur = "";
        rawLen = 0;
        inTok = false;
      }
    } else {
      cur += c;
      rawLen++;
      inTok = true;
    }
  }
  if (inTok) tokens.push({ value: cur, rawLen });
  const afterSpace = seg.length > 0 && /\s$/.test(seg) && !quote;
  return { tokens, afterSpace };
}

/** Parses `line` (prompt input up to cursor) into a structured `CommandContext`. */
export function parseCommandContext(line: string): CommandContext {
  const segment = lastSegment(line);
  const { tokens, afterSpace } = tokenizeSegment(segment);

  // Strip leading `VAR=val` assignments and `sudo` / `env` wrappers.
  let idx = 0;
  while (idx < tokens.length) {
    const v = tokens[idx].value;
    const isLastTyping = !afterSpace && idx === tokens.length - 1;
    if (isLastTyping) break;
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(v) || v === "sudo" || v === "env" || v === "time" || v === "npx") {
      idx++;
      continue;
    }
    break;
  }

  const rest = tokens.slice(idx);
  const current = afterSpace ? { value: "", rawLen: 0 } : (rest[rest.length - 1] ?? { value: "", rawLen: 0 });
  const before = afterSpace ? rest : rest.slice(0, -1);

  if (before.length === 0) {
    return {
      line,
      segment,
      command: "",
      subcommands: [],
      usedFlags: [],
      prevFlag: "",
      currentToken: current.value,
      rawTokenLength: current.rawLen,
      afterSpace,
      slot: "command",
    };
  }

  const command = before[0].value.replace(/^.*[\\/]/, "").replace(/\.exe$/i, "");
  const argsBefore = before.slice(1).map((t) => t.value);
  const usedFlags: string[] = [];
  const subcommands: string[] = [];
  for (const a of argsBefore) {
    if (a.startsWith("-")) usedFlags.push(a.split("=")[0]);
    else if (usedFlags.length === 0 && subcommands.length < 2 && /^[A-Za-z0-9_-]+$/.test(a)) subcommands.push(a);
  }

  const prev = argsBefore[argsBefore.length - 1] ?? "";
  let slot: CursorSlot = "arg";
  let prevFlag = "";
  if (current.value.startsWith("-")) {
    slot = "flag";
  } else if (prev.startsWith("-") && !prev.includes("=")) {
    slot = "flagValue";
    prevFlag = prev;
  } else if (subcommands.length === 0 && usedFlags.length === 0) {
    slot = "subcommand";
  }

  return {
    line,
    segment,
    command,
    subcommands,
    usedFlags,
    prevFlag,
    currentToken: current.value,
    rawTokenLength: current.rawLen,
    afterSpace,
    slot,
  };
}
