/** Reads the `line` column from `supabase db query -o json`, wrapped or plain. */
export function parseQueryLines(output: string): string[] {
  const start = output.search(/[[{]/);
  const parsed: unknown = start < 0 ? null : JSON.parse(output.slice(start));
  const rows = Array.isArray(parsed) ? parsed : (parsed as { rows?: unknown } | null)?.rows;
  if (!Array.isArray(rows)) throw new Error('The database query returned no rows list.');
  return rows.map((row: { line?: unknown }) => {
    if (typeof row.line !== 'string') throw new Error('The database query rows have no line column.');
    return row.line;
  });
}

/** What the live database lacks, and what it has that the migrations never gave it. */
export function diffPermissions(expected: readonly string[], live: readonly string[]): {
  missing: string[]; extra: string[];
} {
  if (!expected.length) throw new Error('Nothing was read from the expected database.');
  if (!live.length) throw new Error('Nothing was read from the live database.');
  const wanted = new Set(expected);
  const actual = new Set(live);
  return {
    missing: [...wanted].filter(line => !actual.has(line)).sort(),
    extra: [...actual].filter(line => !wanted.has(line)).sort(),
  };
}
