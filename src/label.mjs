// Nutrition OCR is a draft. The user confirms the printed column and portion before saving.
const nutrientRows = [
  ["kcal", /^(?:total\s+)?(?:energy(?:\s+value)?|calories(?!\s+from))\b/i],
  ["protein", /^proteins?\b/i],
  ["carbs", /^(?:total\s+)?(?:carbohydrates?|carbs?)\b/i],
  ["fat", /^(?:total\s+)?fats?\b/i]
];

const basisPattern = /\b(?:per|amount\s+per)\s*(?:(100)\s*(g(?:rams?)?|ml)\b|(serving|serve|portion|pack(?:age)?)\b)/gi;
function basisFor(match) {
  if (match[1]) return match[2].toLowerCase() === "ml" ? "100ml" : "100g";
  return match[3].toLowerCase().startsWith("pack") ? "pack" : "serving";
}

function rowValues(tail, nutrient) {
  // Discard units attached to the row heading, footnote markers and % Daily Value figures.
  if (nutrient === "kcal" && /^\s*\(kJ\)/i.test(tail)) return [];
  const text = tail.replace(/^\s*\([^)]+\)/, "").replace(/\*\d+/g, "")
    .replace(/\b\d+(?:[.,]\d+)?\s*%/g, "");
  const values = [];
  const tokens = /(<\s*)?(\d+(?:[.,]\d+)?)\s*(kcal|kj|mg|g)?\b/gi;
  for (const match of text.matchAll(tokens)) {
    const value = Number(match[2].replace(",", "."));
    const unit = (match[3] ?? "").toLowerCase();
    if (nutrient === "kcal" && unit === "kj") continue;
    if (nutrient !== "kcal" && (unit === "kcal" || unit === "kj")) continue;
    values.push(match[1] ? null : unit === "mg" ? value / 1000 : value);
  }
  return values;
}

export function parseNutritionLabel(text) {
  const lines = text.normalize("NFKC").split(/\r?\n/).map((line) => line.trim().replace(/^[|•;:]+\s*/, ""));
  const rows = {};
  const printedBases = [];
  const excluded = new Set();
  let readingRows = false;
  for (const line of lines) {
    const nutrient = nutrientRows.find(([, pattern]) => pattern.test(line));
    if (!nutrient) {
      if (!readingRows) printedBases.push(...Array.from(line.matchAll(basisPattern), basisFor));
      continue;
    }
    readingRows = true;
    const [key, pattern] = nutrient;
    const tail = line.replace(pattern, "");
    // Energy alone could be printed in kilojoules. Only prefill calories when the unit is clear.
    if (key === "kcal" && /^(?:total\s+)?energy\b/i.test(line) && !/\bkcal\b/i.test(tail)) continue;
    const values = rowValues(tail, key);
    if (values.length) {
      if (key in rows) excluded.add(key);
      else rows[key] = values;
    }
  }
  for (const key of excluded) delete rows[key];

  const count = Math.min(3, Math.max(1, printedBases.length, ...Object.values(rows).map((values) => values.length)));
  return Array.from({ length: count }, (_, index) => ({
    basis: printedBases.length === count ? printedBases[index] : "",
    nutrition: Object.fromEntries(nutrientRows.map(([key]) => [
      key, rows[key]?.length === count ? rows[key][index] ?? null : null
    ]))
  }));
}

export function portionFactor(basis, quantity) {
  if (!["100g", "100ml", "serving", "pack"].includes(basis) || !Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("Confirm the label basis and the amount in one portion.");
  }
  return basis === "100g" || basis === "100ml" ? quantity / 100 : quantity;
}
