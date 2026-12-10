function calendarDay(year: number, month: number, day: number) {
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

export function daysUntil(value: unknown, now: Date) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const target = calendarDay(year, month, day);
  if (new Date(target * 86_400_000).toISOString().slice(0, 10) !== value) return null;
  return target - calendarDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
