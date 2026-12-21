/** Lines added or changed, by file, from "git diff --unified=0". Deleted lines need no coverage. */
export function changedLines(diff: string): Map<string, Set<number>> {
  const result = new Map<string, Set<number>>();
  let lines: Set<number> | undefined;

  for (const row of diff.split('\n')) {
    if (row.startsWith('+++ ')) {
      const file = row.startsWith('+++ b/') ? row.slice(6) : undefined;
      lines = file ? new Set() : undefined;
      if (file && lines) result.set(file, lines);
      continue;
    }
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/u.exec(row);
    if (!hunk || !lines) continue;
    const start = Number(hunk[1]);
    const count = Number(hunk[2] ?? 1);
    for (let line = start; line < start + count; line++) lines.add(line);
  }
  return result;
}
