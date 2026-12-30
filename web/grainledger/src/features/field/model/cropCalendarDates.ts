export function vietnamToday(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function shiftCalendarMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function formatCalendarMonth(month: string): string {
  const [year, value] = month.split("-");
  return `${value}/${year}`;
}

export function initialSeasonMonth(startsOn: string, endsOn: string, preferred = vietnamToday().slice(0, 7)): string {
  const first = startsOn.slice(0, 7);
  const last = endsOn.slice(0, 7);
  return preferred < first ? first : preferred > last ? last : preferred;
}

export function calendarMonthCells(month: string): Array<string | null> {
  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const days = last.getUTCDate();
  return Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    return day > 0 && day <= days ? `${month}-${String(day).padStart(2, "0")}` : null;
  });
}
