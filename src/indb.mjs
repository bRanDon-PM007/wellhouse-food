import { scaleNutrition } from "./nutrition.mjs?v=1";

export const workbookUrl = "https://www.anuvaad.org.in/wp-content/uploads/2020/07/Anuvaad_INDB_2024.11.xlsx";
export const databankUrl = "https://www.anuvaad.org.in/indian-nutrient-databank/";

const nutrientKeys = { kcal: "energy_kcal", protein: "protein_g", carbs: "carb_g", fat: "fat_g" };
const pieceUnits = new Set(("piece biscuit slice sandwich parantha paratha egg cookie cutlet poori pancake ladoo " +
  "vada burfi cheela dosa roti kabab samosa patty pakora omelette idli kofta kachori kebab roll " +
  "uttapam appam dhokla chapati naan bhatura gulab-jamun tikki thepla khakhra pesarattu bun").split(" "));

function nutrientValues(row, prefix = "") {
  return Object.fromEntries(Object.entries(nutrientKeys).map(([key, column]) => {
    const value = row[prefix + column];
    return [key, typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null];
  }));
}

export async function readIndbWorkbook(file) {
  if (!file || file.size === 0 || file.size > 8 * 1024 * 1024) {
    throw new Error("Choose the INDB workbook. The file must be under 8 MB.");
  }
  const { read, utils } = await import("../vendor/indb-v1/xlsx.mjs");
  const workbook = read(await file.arrayBuffer(), { type: "array", sheetRows: 2500, cellFormula: false, cellHTML: false });
  const rows = workbook.SheetNames.map((name) => utils.sheet_to_json(workbook.Sheets[name], { raw: true }));
  const recipes = rows.find((sheet) => sheet.some((row) => "food_code" in row && "energy_kcal" in row && "servings_unit" in row));
  if (!recipes) throw new Error("This workbook doesn’t have the INDB recipe columns.");

  const foods = new Map();
  for (const row of recipes) {
    const code = String(row.food_code ?? "").trim();
    const name = String(row.food_name ?? "").trim();
    const per100g = nutrientValues(row);
    if (!/^[a-z0-9-]{3,30}$/i.test(code) || !name || name.length > 220 || per100g.kcal === null) continue;
    const sourceUnit = String(row.servings_unit ?? "").trim().toLowerCase();
    const source = nutrientValues(row, "unit_serving_");
    const variants = [
      { unit: "katori", grams: 150, nutrition: scaleNutrition(per100g, 1.5) },
      { unit: "plate", grams: 200, nutrition: scaleNutrition(per100g, 2) }
    ];
    const isPiece = pieceUnits.has(sourceUnit.replace(/\s+/g, "-")) || /\bpiece$/.test(sourceUnit);
    const isBowl = /\bbowl\b/.test(sourceUnit);
    const isPlate = /\bplate\b/.test(sourceUnit);
    if (source.kcal != null && sourceUnit && !isBowl && !isPlate && !/^(ml|gm|g)$/.test(sourceUnit)) {
      variants.unshift({ unit: isPiece ? "piece" : "serving", sourceUnit, nutrition: source });
    }
    const preferred = isPlate ? variants.find(({ unit }) => unit === "plate") : variants[0];
    foods.set("indb-" + code, { id: "indb-" + code, name, ...preferred, variants, source: "indb" });
  }
  if (!foods.size) throw new Error("No usable INDB recipes were found in this workbook.");
  return [...foods.values()];
}
