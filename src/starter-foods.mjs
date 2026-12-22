// USDA FoodData Central, FNDDS 2021–2023 (CC0). Values below are per 100 g.
import { scaleNutrition } from "./nutrition.mjs?v=1";

export const starterFoods = [
  [2707427, "Dal", "katori", 150, "dhal daal lentils", {"kcal": 145, "protein": 8.6, "carbs": 19.2, "fat": 4.31}],
  [2707713, "Roti (chapati, medium)", "piece", 40, "chappatti phulka", {"kcal": 299, "protein": 7.85, "carbs": 46.1, "fat": 9.2}],
  [2708408, "Cooked white rice", "katori", 150, "chawal plain rice", {"kcal": 129, "protein": 2.67, "carbs": 28.0, "fat": 0.28}],
  [2708346, "Idli", "piece", 38, "", {"kcal": 128, "protein": 6.36, "carbs": 25.0, "fat": 0.35}],
  [2707430, "Sambar", "katori", 150, "sambhar", {"kcal": 86.0, "protein": 4.33, "carbs": 11.8, "fat": 2.71}],
  [2708347, "Plain dosa (medium)", "piece", 80, "dosai", {"kcal": 210, "protein": 5.7, "carbs": 37.0, "fat": 4.05}],
  [2709129, "Dosa with filling (medium)", "piece", 267, "dosai", {"kcal": 184, "protein": 5.46, "carbs": 30.8, "fat": 4.27}],
  [2705418, "Plain whole-milk curd", "katori", 150, "dahi yogurt yoghurt", {"kcal": 78.0, "protein": 3.82, "carbs": 5.57, "fat": 4.48}],
  [2707715, "Paratha", "piece", 70, "parantha", {"kcal": 326, "protein": 6.36, "carbs": 45.4, "fat": 13.2}],
  [2709631, "Palak paneer", "katori", 150, "spinach cottage cheese", {"kcal": 101, "protein": 5.42, "carbs": 4.28, "fat": 7.02}],
  [2710067, "Vegetable curry", "katori", 150, "sabzi subzi", {"kcal": 86.0, "protein": 1.6, "carbs": 8.81, "fat": 5.27}],
  [2706538, "Chicken biryani", "plate", 200, "biriyani", {"kcal": 104, "protein": 7.15, "carbs": 13.6, "fat": 2.38}],
  [2708985, "Vegetable biryani", "plate", 200, "veg biriyani", {"kcal": 109, "protein": 1.93, "carbs": 17.9, "fat": 3.2}],
  [2707381, "Plain cooked kidney beans", "katori", 150, "rajma beans", {"kcal": 126, "protein": 8.62, "carbs": 22.7, "fat": 0.5}],
  [2707416, "Plain cooked chickpeas", "katori", 150, "chana chick pea garbanzo", {"kcal": 163, "protein": 8.81, "carbs": 27.3, "fat": 2.58}],
  [2705740, "Paneer", "katori", 150, "cheese", {"kcal": 299, "protein": 15.9, "carbs": 22.5, "fat": 15.5}],
  [2707613, "Naan (quarter of a large naan)", "piece", 44, "nan", {"kcal": 311, "protein": 11.1, "carbs": 50.2, "fat": 7.28}],
  [2708730, "Samosa (regular)", "piece", 100, "", {"kcal": 310, "protein": 5.14, "carbs": 33.2, "fat": 17.5}],
  [2709224, "Banana", "piece", 126, "kela fruit fruits", {"kcal": 97.0, "protein": 0.74, "carbs": 22.7, "fat": 0.28}],
  [2709242, "Mango (sliced)", "katori", 150, "aam fruit fruits", {"kcal": 60.0, "protein": 0.82, "carbs": 15.0, "fat": 0.38}],
  [2705385, "Whole milk", "serving", 244, "doodh cup", {"kcal": 61.0, "protein": 3.27, "carbs": 4.63, "fat": 3.2}],
].map(([fdcId, name, unit, grams, aliases, per100g]) => ({
  id: "usda-" + fdcId, name, unit, grams, aliases, fdcId,
  nutrition: Object.fromEntries(Object.entries(scaleNutrition(per100g, grams / 100))
    .map(([key, value]) => [key, Number(value.toFixed(5))]))
}));
