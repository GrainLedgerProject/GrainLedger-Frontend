const EXPLICIT_OFFSET_PATTERN = /(?:Z|[+-]\d{2}:\d{2})$/i;

export const localNow = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

export function hasExplicitTimezoneOffset(value: string): boolean {
  return EXPLICIT_OFFSET_PATTERN.test(value.trim());
}

/**
 * Normalize a datetime-local or ISO timestamp into an ISO-8601 string with an
 * explicit timezone offset (`Z` or `±HH:mm`) required by BE `/api/mrl-versions/resolve`.
 */
export function toExplicitOffsetIso(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Decision timestamp is required.");
  }
  if (hasExplicitTimezoneOffset(trimmed)) {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Invalid decision timestamp.");
    }
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid decision timestamp.");
  }
  const offsetMinutes = -parsed.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(parsed.getSeconds())}${sign}${hh}:${mm}`;
}
