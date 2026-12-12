export function fileName(path: string) {
  return path.split(/[\\/]/).filter(Boolean).at(-1) || path;
}

export function uniquePaths(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  return input.filter((path): path is string => {
    if (typeof path !== "string" || !/^(?:[a-z]:[\\/]|\\\\[^\\])/i.test(path) || path.includes("\0")) return false;
    const key = path.replaceAll("/", "\\").replace(/\\+$/, "").toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
