import { dayKey } from "./nutrition.mjs?v=1";

export function shiftDay(day, offset) {
  const date = new Date(day + "T12:00");
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}

export function dailyCalories(entries, profileId) {
  const days = new Map();
  for (const entry of entries) {
    if (entry.profileId !== profileId) continue;
    days.set(entry.day, (days.get(entry.day) ?? 0) + (entry.nutrition.kcal ?? 0));
  }
  return days;
}

export function chartRange(day, today) {
  const end = [today, shiftDay(day, 6)].sort()[0];
  return { start: shiftDay(end, -27), end };
}

export function chartDays({ start, end }, calories) {
  const bars = [];
  for (let day = start; day <= end; day = shiftDay(day, 1)) {
    bars.push({ day, value: calories.get(day) ?? 0, logged: calories.has(day) });
  }
  return bars;
}
