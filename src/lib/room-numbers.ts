/** Rooms typed in one go: "101-110, 201, 203". */
export const MAX_ROOMS_AT_ONCE = 100;
const MAX_LENGTH = 12; // as in the database

/**
 * The room numbers meant, each once and in the order typed; null when there is nothing to add or a part makes no sense
 * (a range that runs backwards, too many rooms, a name that is too long). Only digits with the same letters before them
 * make a range ("A1-A5", "001-010" keeps its zeros); "Villa-2" is a name.
 */
export function roomNumbers(typed: string): string[] | null {
  const out = new Set<string>();
  for (const part of typed.split(/[,;፣\n]+/).map((p) => p.trim()).filter(Boolean)) {
    const range = /^(\D*?)(\d{1,6})\s*[-–—]\s*(\D*?)(\d{1,6})$/.exec(part);
    if (range && (range[3] === "" || range[3] === range[1])) {
      const [, prefix, first, , last] = range;
      const from = Number(first);
      const to = Number(last);
      if (to < from || to - from >= MAX_ROOMS_AT_ONCE) return null;
      for (let n = from; n <= to; n += 1) out.add(prefix + String(n).padStart(first.startsWith("0") ? first.length : 0, "0"));
    } else out.add(part.replace(/\s+/g, " "));
  }
  const list = [...out];
  return list.length === 0 || list.length > MAX_ROOMS_AT_ONCE || list.some((n) => n.length > MAX_LENGTH) ? null : list;
}
