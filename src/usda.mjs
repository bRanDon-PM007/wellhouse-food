import { scaleNutrition } from "./nutrition.mjs?v=1";

const release = "2018-04";
const catalogUrl = new URL("../data/usda-sr-legacy-2018.json", import.meta.url);

export async function downloadUsdaFoods() {
  const response = await fetch(catalogUrl);
  if (!response.ok) throw new Error("The USDA catalog couldn’t download. Try again while online.");
  const catalog = await response.json();
  if (catalog.release !== release || catalog.foods?.length !== 7793) {
    throw new Error("The USDA catalog download was incomplete.");
  }
  return catalog.foods;
}

export function asUsdaFoods(rows) {
  return rows.map(([fdcId, name, kcal, protein, carbs, fat, piece]) => {
    const per100g = { kcal, protein, carbs, fat };
    const portion = (unit, grams) => ({
      unit, grams,
      nutrition: Object.fromEntries(Object.entries(scaleNutrition(per100g, grams / 100))
        .map(([key, value]) => [key, Number(value.toFixed(6))]))
    });
    const serving = portion("serving", 100);
    const variants = [serving, portion("katori", 150), portion("plate", 200)];
    const onePiece = piece ? { ...portion("piece", piece[0]), sourceUnit: piece[1] } : null;
    if (onePiece) variants.unshift(onePiece);
    return { id: "usda-" + fdcId, fdcId, name, variants, ...(onePiece ?? serving) };
  });
}
