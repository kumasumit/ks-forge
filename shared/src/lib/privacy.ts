// macOS privacy protection (D52): a command that reads Desktop, Documents, Downloads, iCloud Drive,
// a removable volume and so on without the app's permission fails with "Operation not permitted".
// The same words also come from locked or system-protected files, so the bar is only offered when the
// command or its folder points at a place macOS protects.

const PROTECTED_PLACE = /(^|[\\/"'\s~])(Desktop|Documents|Downloads|Library|Mobile Documents|iCloud Drive|Volumes|Movies|Music|Pictures)([\\/"'\s]|$)/;

export function looksLikeMacPrivacyBlock(outputLines: readonly string[], command: string, cwd: string): boolean {
  if (!outputLines.some((l) => /operation not permitted/i.test(l))) return false;
  return PROTECTED_PLACE.test(command) || PROTECTED_PLACE.test(cwd + "/");
}
