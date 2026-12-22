"""Build Wellhouse's offline catalog from the USDA April 2018 SR Legacy JSON ZIP."""

import argparse
import json
import re
from pathlib import Path
from zipfile import ZipFile


NUTRIENTS = (1008, 1003, 1005, 1004)
COUNTED_PORTION = re.compile(
    r"^(?:(?:extra |very )?(?:medium|small|large)\b|"
    r"(?:pieces?|slices?|fruits?|eggs?|kernels?|cookies?|crackers?|fillets?|"
    r"muffins?|buns?|rolls?|tortillas?|patties?|pancakes?|waffles?|cloves?|"
    r"berries|cherries|grapes|peanuts?|almonds?|nuts?|sticks?|ears?|shells?|wedges?)\b)",
    re.IGNORECASE,
)
MEASURE = re.compile(r"\b(?:cup|tablespoon|tbsp|teaspoon|tsp|container|package|box|oz)\b", re.IGNORECASE)


def piece_weight(portions):
    choices = []
    for portion in portions:
        label = " ".join(str(portion.get("modifier") or "").split())
        amount, grams = portion.get("amount"), portion.get("gramWeight")
        if not COUNTED_PORTION.search(label) or MEASURE.search(label) or not amount or not grams:
            continue
        per_piece = round(grams / amount, 4)
        if not 0.1 <= per_piece <= 2500 or amount < 1:
            continue
        # Prefer a medium size and a source record directly measured as one piece.
        priority = (not re.match(r"medium\b", label, re.I), amount != 1)
        choices.append((priority, per_piece, label))
    if choices:
        _, grams, label = min(choices, key=lambda choice: choice[0])
        return [grams, label]


def build(source, output):
    with ZipFile(source) as archive:
        path = next(name for name in archive.namelist() if name.endswith(".json"))
        data = json.load(archive.open(path))
    foods = data["SRLegacyFoods"]
    rows = []
    for food in foods:
        values = {entry["nutrient"]["id"]: entry["amount"] for entry in food["foodNutrients"]}
        nutrition = [values[nutrient] for nutrient in NUTRIENTS]
        assert all(isinstance(value, (float, int)) and value >= 0 for value in nutrition)
        row = [food["fdcId"], food["description"], *nutrition]
        piece = piece_weight(food.get("foodPortions", []))
        if piece:
            row.append(piece)
        rows.append(row)
    assert len(rows) == 7793 and len({row[0] for row in rows}) == len(rows)
    output.write_text(json.dumps({"release": "2018-04", "foods": rows}, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(rows):,} foods, {sum(len(row) == 7 for row in rows):,} with a counted portion, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.source, args.output)
