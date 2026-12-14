// The shell lines the self-test types, kept apart from selftest.ts so they can be tested.
//
// On Windows the default shell may be Windows PowerShell 5.1, PowerShell 7 or cmd, which read
// `&` and `>` differently, so every Windows line runs inside `cmd /c "…"` (FG-005).

/** Prints one line, `want`, that the typed command itself never matches. */
export function shellCheckCommand(windows: boolean): { line: string; want: string } {
  return windows
    ? { line: 'cmd /c "echo ksforge-ok"', want: "ksforge-ok" }
    : { line: "echo ksforge-$((6*7))", want: "ksforge-42" };
}

/** A program that runs for a few seconds, for the running-program check. */
export function sleeperCommand(windows: boolean): string {
  return windows ? 'cmd /c "ping -n 8 127.0.0.1 > NUL"' : "sleep 4";
}

/**
 * A command that prints `lines` numbered lines, an error line and a diagnostic location, then
 * fails with status 2.
 */
export function failingBlockCommand(windows: boolean, path: string, lines = 15): string {
  if (windows) {
    // The loop has its own brackets: after `do @(…)`, cmd takes every following `& …` into
    // the loop body, so `exit` ends the command in the first round (FG-004).
    return `cmd /c "(for /L %i in (1,1,${lines}) do @echo selftest line %i) & echo error: selftest block failure & echo ${path}:2:1 & exit /b 2"`;
  }
  return `sh -c 'i=1; while [ $i -le ${lines} ]; do echo "selftest line $i"; i=$((i+1)); done; echo "error: selftest block failure"; printf "File \\"%s\\", line 2\\n" "'"${path}"'"; exit 2'`;
}
