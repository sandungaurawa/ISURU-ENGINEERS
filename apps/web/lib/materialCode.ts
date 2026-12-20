export function nextMaterialCode(name: string, rows: { code: string; local: boolean }[]) {
  const prefixes = new Map<string, number>();
  const codes = new Map<string, number>();
  for (const { code, local } of rows) {
    const match = /^(.{1,80})-(\d{1,12})$/.exec(code.trim());
    if (!match) continue;
    const [, prefix, digits] = match;
    if (local) prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
    const key = prefix.toLowerCase();
    codes.set(key, Math.max(codes.get(key) ?? 0, Number(digits)));
  }
  const fallback = (name.match(/[a-z0-9]+/gi) ?? [])
    .map((word) => word[0].toUpperCase() + word.slice(1, 3).toLowerCase())
    .join('')
    .slice(0, 30);
  const prefix = [...prefixes].sort((a, b) => b[1] - a[1])[0]?.[0] || fallback || 'MAT';
  return prefix + '-' + String((codes.get(prefix.toLowerCase()) ?? 0) + 1).padStart(3, '0');
}
