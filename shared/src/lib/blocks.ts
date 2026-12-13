// Interactive Command Blocks (built on OSC 133 A/B/C/D + OSC 633;E shell integration):
// tracks each command's start/output/end lines, CWD, exit code, duration, and error lines.

export interface BlockRecord {
  id: string;
  command: string;
  cwd: string;
  promptLine: number;
  inputLine: number;
  inputCol: number;
  outputLine: number;
  endLine: number;
  startedAt: number;
  finishedAt: number;
  exitCode: number | null;
  errorLine: number | null;
}

const ERROR_LINE_RE =
  /(^|\s)(error(\[E\d+\])?:|fatal:|panic|panicked at|FAIL\b|FAILED\b|Traceback \(most recent call last\)|Exception:|SyntaxError:|TypeError:|ReferenceError:|AssertionError:|npm error|ERR!)/i;

/** Scans output lines of a command block and returns the first likely error line offset, or -1. */
export function findErrorLineOffset(lines: string[]): number {
  for (let i = 0; i < lines.length; i++) {
    if (ERROR_LINE_RE.test(lines[i])) return i;
  }
  return -1;
}

/** Formats command execution duration compactly ("42 ms", "1.4 s", "2m 15s"). */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return ms < 10_000 ? `${(Math.round(ms / 100) / 10).toFixed(1)} s` : `${Math.round(ms / 1000)} s`;
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}
