const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function sanitizeId(raw: string, maxLen = 64): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return cleaned || `id_${Date.now()}`;
}

export function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 64 && ID_REGEX.test(id);
}

export function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function clampInt(val: number, min = 0, max = 100000): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function clampFloat(val: number, min = 0, max = 100000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

export function validatePerformanceArrays(
  labels: string[],
  scores: number[],
): { labels: string[]; scores: number[] } {
  const maxItems = 12;
  const safeLabels = labels.slice(0, maxItems).map((l) => clampString(l || 'Babak', 40) || 'Babak');
  const safeScores = scores.slice(0, safeLabels.length).map((s) => clampFloat(s, 0, 100000));
  if (safeLabels.length === 0) {
    return { labels: ['Awal'], scores: [0] };
  }
  return { labels: safeLabels, scores: safeScores };
}
