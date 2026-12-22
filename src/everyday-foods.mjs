// USDA FoodData Central, SR Legacy (April 2018, CC0). Nutrients are per 100 g.
import { scaleNutrition } from "./nutrition.mjs?v=1";

export const everydayFoods = [
  // fruit fruits
  [171688, "Apple (medium, with skin)", "piece", 182, "fruit fruits seb", {"kcal": 52.0, "protein": 0.26, "carbs": 13.8, "fat": 0.17}],
  [169097, "Orange (medium)", "piece", 131, "fruit fruits santra", {"kcal": 47.0, "protein": 0.94, "carbs": 11.8, "fat": 0.12}],
  [169105, "Mandarin (medium)", "piece", 88, "fruit fruits kinnow tangerine orange", {"kcal": 53.0, "protein": 0.81, "carbs": 13.3, "fat": 0.31}],
  [173044, "Guava", "piece", 55, "fruit fruits amrood peru", {"kcal": 68.0, "protein": 2.55, "carbs": 14.3, "fat": 0.95}],
  [169926, "Papaya (cut)", "katori", 150, "fruit fruits papita", {"kcal": 43.0, "protein": 0.47, "carbs": 10.8, "fat": 0.26}],
  [167765, "Watermelon (cut)", "katori", 150, "fruit fruits tarbooz", {"kcal": 30.0, "protein": 0.61, "carbs": 7.55, "fat": 0.15}],
  [169092, "Muskmelon (cut)", "katori", 150, "fruit fruits kharbuja cantaloupe", {"kcal": 34.0, "protein": 0.84, "carbs": 8.16, "fat": 0.19}],
  [174683, "Grapes", "katori", 150, "fruit fruits angoor seedless", {"kcal": 69.0, "protein": 0.72, "carbs": 18.1, "fat": 0.16}],
  [169134, "Pomegranate seeds", "katori", 150, "fruit fruits anar arils", {"kcal": 83.0, "protein": 1.67, "carbs": 18.7, "fat": 1.17}],
  [169124, "Pineapple (cut)", "katori", 150, "fruit fruits ananas", {"kcal": 50.0, "protein": 0.54, "carbs": 13.1, "fat": 0.12}],
  [169118, "Pear (medium)", "piece", 178, "fruit fruits nashpati", {"kcal": 57.0, "protein": 0.36, "carbs": 15.2, "fat": 0.14}],
  [168153, "Green kiwi", "piece", 69, "fruit fruits kiwifruit", {"kcal": 61.0, "protein": 1.14, "carbs": 14.7, "fat": 0.52}],
  [169086, "Lychee", "piece", 9.6, "fruit fruits litchi", {"kcal": 66.0, "protein": 0.83, "carbs": 16.5, "fat": 0.44}],
  [167759, "Sapodilla", "piece", 170, "fruit fruits chikoo chikku sapota", {"kcal": 83.0, "protein": 0.44, "carbs": 20.0, "fat": 1.1}],
  [174687, "Ripe jackfruit (cut)", "katori", 150, "fruit fruits kathal", {"kcal": 95.0, "protein": 1.72, "carbs": 23.2, "fat": 0.64}],
  [167762, "Strawberries (cut)", "katori", 150, "fruit fruits", {"kcal": 32.0, "protein": 0.67, "carbs": 7.68, "fat": 0.3}],
  [171711, "Blueberries", "katori", 150, "fruit fruits", {"kcal": 57.0, "protein": 0.74, "carbs": 14.5, "fat": 0.33}],
  [171719, "Sweet cherry", "piece", 8.2, "fruit fruits cherries", {"kcal": 63.0, "protein": 1.06, "carbs": 16.0, "fat": 0.2}],
  [169949, "Plum", "piece", 66, "fruit fruits aloo bukhara", {"kcal": 46.0, "protein": 0.7, "carbs": 11.4, "fat": 0.28}],
  [169928, "Peach (medium)", "piece", 150, "fruit fruits aadu", {"kcal": 39.0, "protein": 0.91, "carbs": 9.54, "fat": 0.25}],
  [173021, "Fresh fig (medium)", "piece", 50, "fruit fruits anjeer", {"kcal": 74.0, "protein": 0.75, "carbs": 19.2, "fat": 0.3}],
  [168191, "Medjool date", "piece", 24, "fruit fruits khajoor dates", {"kcal": 277, "protein": 1.81, "carbs": 75.0, "fat": 0.15}],
  [168165, "Seedless raisins", "serving", 28.35, "fruit fruits kishmish dried", {"kcal": 299, "protein": 3.3, "carbs": 79.3, "fat": 0.25}],
  [171705, "Avocado (cut)", "katori", 150, "fruit fruits butter fruit", {"kcal": 160, "protein": 2.0, "carbs": 8.53, "fat": 14.7}],
  [170169, "Fresh coconut flesh", "piece", 45, "fruit fruits nariyal", {"kcal": 354, "protein": 3.33, "carbs": 15.2, "fat": 33.5}],
  [170174, "Coconut water (cup)", "serving", 240, "fruit fruits nariyal pani", {"kcal": 19.0, "protein": 0.72, "carbs": 3.71, "fat": 0.2}],
  // vegetable vegetables
  [170393, "Raw carrot (medium)", "piece", 61, "vegetable vegetables gajar", {"kcal": 41.0, "protein": 0.93, "carbs": 9.58, "fat": 0.24}],
  [168409, "Raw cucumber with peel", "katori", 150, "vegetable vegetables kheera kakdi", {"kcal": 15.0, "protein": 0.65, "carbs": 3.63, "fat": 0.11}],
  [170457, "Raw tomato (medium)", "piece", 123, "vegetable vegetables tamatar", {"kcal": 18.0, "protein": 0.88, "carbs": 3.89, "fat": 0.2}],
  [170000, "Raw onion (medium)", "piece", 110, "vegetable vegetables pyaz pyaaz", {"kcal": 40.0, "protein": 1.1, "carbs": 9.34, "fat": 0.1}],
  [170427, "Raw green capsicum (medium)", "piece", 119, "vegetable vegetables shimla mirch bell pepper", {"kcal": 20.0, "protein": 0.86, "carbs": 4.64, "fat": 0.17}],
  [170438, "Boiled potato", "piece", 136, "vegetable vegetables aloo", {"kcal": 87.0, "protein": 1.87, "carbs": 20.1, "fat": 0.1}],
  [168483, "Baked sweet potato (medium)", "piece", 114, "vegetable vegetables shakarkandi", {"kcal": 90.0, "protein": 2.01, "carbs": 20.7, "fat": 0.15}],
  [170397, "Boiled cauliflower", "katori", 150, "vegetable vegetables gobi gobhi", {"kcal": 23.0, "protein": 1.84, "carbs": 4.11, "fat": 0.45}],
  [169967, "Boiled broccoli", "katori", 150, "vegetable vegetables", {"kcal": 35.0, "protein": 2.38, "carbs": 7.18, "fat": 0.41}],
  [168463, "Boiled spinach", "katori", 150, "vegetable vegetables palak", {"kcal": 23.0, "protein": 2.97, "carbs": 3.75, "fat": 0.26}],
  [169261, "Boiled okra", "katori", 150, "vegetable vegetables bhindi ladies finger", {"kcal": 22.0, "protein": 1.87, "carbs": 4.51, "fat": 0.21}],
  [169229, "Boiled brinjal", "katori", 150, "vegetable vegetables baingan eggplant aubergine", {"kcal": 35.0, "protein": 0.83, "carbs": 8.73, "fat": 0.23}],
  [169233, "Boiled bottle gourd", "katori", 150, "vegetable vegetables lauki doodhi calabash", {"kcal": 15.0, "protein": 0.6, "carbs": 3.69, "fat": 0.02}],
  [168394, "Boiled bitter gourd", "katori", 150, "vegetable vegetables karela balsam pear", {"kcal": 19.0, "protein": 0.84, "carbs": 4.32, "fat": 0.18}],
  [170420, "Boiled green peas", "katori", 150, "vegetable vegetables matar", {"kcal": 84.0, "protein": 5.36, "carbs": 15.6, "fat": 0.22}],
  [169230, "Raw garlic (clove)", "piece", 3, "vegetable vegetables lahsun", {"kcal": 149, "protein": 6.36, "carbs": 33.1, "fat": 0.5}],
  [169231, "Raw ginger (teaspoon)", "serving", 2, "vegetable vegetables adrak", {"kcal": 80.0, "protein": 1.82, "carbs": 17.8, "fat": 0.75}],
  // grains pulses cooked staples
  [169704, "Cooked brown rice", "katori", 150, "grains pulses cooked staples chawal", {"kcal": 123, "protein": 2.74, "carbs": 25.6, "fat": 0.97}],
  [173905, "Oats cooked with water", "katori", 150, "grains pulses cooked staples oatmeal porridge", {"kcal": 71.0, "protein": 2.54, "carbs": 12.0, "fat": 1.52}],
  [168871, "Cooked millet", "katori", 150, "grains pulses cooked staples", {"kcal": 119, "protein": 3.51, "carbs": 23.7, "fat": 1.0}],
  [168917, "Cooked quinoa", "katori", 150, "grains pulses cooked staples", {"kcal": 120, "protein": 4.4, "carbs": 21.3, "fat": 1.92}],
  [174257, "Boiled whole moong", "katori", 150, "grains pulses cooked staples mung green gram", {"kcal": 105, "protein": 7.02, "carbs": 19.2, "fat": 0.38}],
  [172421, "Plain boiled lentils", "katori", 150, "grains pulses cooked staples", {"kcal": 116, "protein": 9.02, "carbs": 20.1, "fat": 0.38}],
  // nuts seeds
  [170567, "Almond", "piece", 1.2, "nuts seeds badam almonds", {"kcal": 579, "protein": 21.2, "carbs": 21.6, "fat": 49.9}],
  [170162, "Raw cashews", "serving", 28.35, "nuts seeds kaju cashew", {"kcal": 553, "protein": 18.2, "carbs": 30.2, "fat": 43.8}],
  [170187, "Walnut halves", "serving", 28.35, "nuts seeds akhrot walnuts", {"kcal": 654, "protein": 15.2, "carbs": 13.7, "fat": 65.2}],
  [173806, "Dry-roasted peanuts, unsalted", "serving", 28.35, "nuts seeds moongphali groundnut", {"kcal": 587, "protein": 24.4, "carbs": 21.3, "fat": 49.7}],
  [170184, "Raw pistachios", "serving", 28.35, "nuts seeds pista", {"kcal": 560, "protein": 20.2, "carbs": 27.2, "fat": 45.3}],
  [170554, "Chia seeds", "serving", 28.35, "nuts seeds", {"kcal": 486, "protein": 16.5, "carbs": 42.1, "fat": 30.7}],
  [169414, "Whole flaxseed (tablespoon)", "serving", 10.3, "nuts seeds alsi", {"kcal": 534, "protein": 18.3, "carbs": 28.9, "fat": 42.2}],
  // protein
  [173424, "Hard-boiled egg (large)", "piece", 50, "protein anda", {"kcal": 155, "protein": 12.6, "carbs": 1.12, "fat": 10.6}],
  [171477, "Roasted chicken breast, skinless", "katori", 150, "protein murgh cooked meat", {"kcal": 165, "protein": 31.0, "carbs": 0.0, "fat": 3.57}],
  [172475, "Firm tofu, raw", "serving", 100, "protein", {"kcal": 144, "protein": 17.3, "carbs": 2.78, "fat": 8.72}],
  [170894, "Plain nonfat Greek yogurt", "katori", 150, "protein dahi yoghurt dairy", {"kcal": 59.0, "protein": 10.2, "carbs": 3.6, "fat": 0.39}],
  [175168, "Cooked Atlantic salmon", "serving", 85, "protein fish machli", {"kcal": 206, "protein": 22.1, "carbs": 0.0, "fat": 12.4}],
  // cooking oil fat
  [173412, "Ghee (tablespoon)", "serving", 12.8, "cooking oil fat clarified butter", {"kcal": 876, "protein": 0.28, "carbs": 0.0, "fat": 99.5}],
  [171413, "Olive oil (teaspoon)", "serving", 4.5, "cooking oil fat", {"kcal": 884, "protein": 0.0, "carbs": 0.0, "fat": 100}],
].map(([fdcId, name, unit, grams, aliases, per100g]) => {
  const portion = (unit, grams) => ({
    unit, grams,
    nutrition: Object.fromEntries(Object.entries(scaleNutrition(per100g, grams / 100))
      .map(([key, value]) => [key, Number(value.toFixed(5))]))
  });
  const preferred = portion(unit, grams);
  const variants = [preferred];
  if (unit !== "katori" && (aliases.startsWith("fruit ") || aliases.startsWith("vegetable "))) {
    variants.push(portion("katori", 150));
  }
  if (unit !== "serving") variants.push(portion("serving", 100));
  return { id: "usda-" + fdcId, fdcId, name, aliases, variants, ...preferred };
});
