// The shell lines the self-test types, kept apart from selftest.ts so they can be tested.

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
