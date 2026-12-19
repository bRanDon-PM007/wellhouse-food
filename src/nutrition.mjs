export const nutrients = [
  ["kcal", "Calories", "kcal"],
  ["protein", "Protein", "g"],
  ["carbs", "Carbs", "g"],
  ["fat", "Fat", "g"]
];

export const meals = ["Breakfast", "Lunch", "Dinner", "Snacks"];
export const units = ["katori", "plate", "piece", "serving"];

export function scaleNutrition(values, amount) {
  return Object.fromEntries(nutrients.map(([key]) => [
    key, values[key] == null ? null : values[key] * amount
  ]));
}

export function totalNutrition(entries) {
  return Object.fromEntries(nutrients.map(([key]) => {
    const known = entries.map((entry) => entry.nutrition[key]).filter((value) => value != null);
    return [key, {
      value: known.reduce((sum, value) => sum + value, 0),
      missing: entries.length - known.length
    }];
  }));
}

export function dayKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0")).join("-");
}

export function timeKey(date = new Date()) {
  return [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
}
