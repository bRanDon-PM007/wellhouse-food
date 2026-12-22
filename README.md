# Wellhouse Food

This is the initial working v2 build. It starts with four profiles and a starter food catalog. The household shares a food library while each person has a separate timestamped diary. Foods can be saved per katori, plate, piece, or serving. The diary can log different amounts for several people in one action. Recents offers one-tap repeat logging into Snacks. History supports past-day selection, edits, and individual deletion. A basic daily recap is calculated locally.

## Preview on this Mac

From the Wellhouse Food folder, run:

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Open [Wellhouse Food on localhost](http://127.0.0.1:8766/) in Chrome. Keep using the same address to see existing test data. Browser modules and offline installation use a local server or HTTPS.

Food has a dedicated IndexedDB database, manifest ID, and cache prefix. Deployment should use a separate path or origin with a dedicated service worker scope. The water logger keeps its existing deployment.

## Starter food catalog

The Library and Log food picker include 21 starter entries from FNDDS 2021–2023 and 63 everyday foods from SR Legacy (April 2018). Both are available from [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/) under CC0. The everyday foods include fruits, vegetables, grains, pulses, nuts, and proteins. Search English or common Indian names, such as amrood for guava. The catalog contains the source food IDs and original reference nutrients per 100 g. Piece sizes follow the dataset reference portions. Wellhouse assumes 150 g per katori and 200 g for a plate of biryani. Those are logging references, and household recipes and portion weights vary. Editing a starter food saves a household version under the same ID so future logs use your values. Historical entries keep their original recorded nutrition.

## Download the full SR Legacy catalog

Choose **Library → Download USDA foods** once while online. The compact catalog includes all 7,793 April 2018 SR Legacy foods with their USDA name, energy, protein, carbohydrate, and fat values. Wellhouse stores the downloaded rows in a separate IndexedDB record. One search combines the imported INDB recipes, USDA catalog, starter foods, and saved household foods, with household edits taking priority. Past logs keep their original nutrition values.

The download is about 0.71 MB before transfer compression. Reference sizes are 100 g per serving, 150 g per katori, and 200 g per plate. Piece is offered when USDA lists a usable counted portion such as a slice or a medium fruit. The catalog covers [USDA FoodData Central SR Legacy](https://fdc.nal.usda.gov/download-datasets/), with branded products and other FDC collections available as separate source downloads. The generator in `tools/build-usda-sr-legacy.py` reads the official JSON ZIP and creates the app’s compact catalog. USDA FDC data are CC0.

## Import the Indian Nutrient Databank

Open **Library → Import Indian foods**. Download the official Anuvaad workbook from the dialog, then choose that .xlsx file. Wellhouse imports up to the 1,014 recipe rows of the November 2024 release into this device's browser storage. The public app ships the reader, and obtains recipe numbers only from your selected workbook. Reimporting replaces only the imported catalog. Your own foods, edits, and earlier logs remain available.

Katori and plate values use the INDB per-100-g figures scaled to a 150 g or 200 g reference. A piece uses the published serving figure when the workbook identifies a single item such as a roti, idli, or dosa. Other individually defined servings show the original unit where practical. These values describe reference recipes, and home recipes and portions can differ. You can edit an entry for future logging.

Source: [Anuvaad Indian Nutrient Databank](https://www.anuvaad.org.in/indian-nutrient-databank/). Workbook reading is handled locally with SheetJS Community Edition 0.20.3. Its license is in `vendor/indb-v1`.

## Scan a nutrition label

Open **Library → Scan label** and take or choose a clear photo of an English-language nutrition table. The first scan downloads the text reader and its language data. Scanning runs locally and the photo stays in memory until the scan finishes. Wellhouse can reuse cached scanner files offline after the first successful scan.

Check the values for calories, protein, total carbohydrates, and total fat in the review form. If a label has several columns, choose one and confirm its basis. For values per 100 g or 100 ml, enter how many grams or millilitres are in your saved household portion. For values per serving, enter the fraction or number of printed servings in one saved portion. For example, when one serving is two biscuits, enter 0.5 servings to save one piece. Missing macros stay blank. Manual entry remains available.

The OCR bundle includes Tesseract.js 6.0.1, Tesseract.js-core 6.0.0 (LSTM and SIMD LSTM browser builds), and English trained data from tessdata_fast 4.1.0. Their licenses are in `vendor/ocr-v1`.

## Offline daily summaries with Gemma

Open **Diary → Daily recap → Download Gemma (2 GB)** while on Wi-Fi. The app checks WebGPU and prepares the browser runtime before downloading the pinned Gemma 4 E2B web weights. Keep Wellhouse open during the first download. Once the model is ready, log some food and choose **Summarize my day**. The summary can run without a connection. Use **Remove model** in Daily recap to free the model storage.

Gemma receives computed counts and macro totals for the active profile and day. Food names, profile names, photos, and glucose records are excluded from the prompt. The plain recap remains available. Running the model uses the browser's WebGPU support and available memory, so it may fail on some devices.

The code and model are downloaded as static files. The runtime is cached per app version and the model is stored in the browser's private file system, separate from the food diary's IndexedDB. The Web Locks API prevents simultaneous model operations across Wellhouse Food windows. An interrupted download leaves no usable model and can be retried. No API key, Gallery install, or inference service is needed.

- Runtime source: [LiteRT-LM 0.21.0](https://www.npmjs.com/package/@litert-lm/core/v/0.21.0) and [LiteRT utils 2.6.0](https://www.npmjs.com/package/@litertjs/utils/v/2.6.0). Vendored JavaScript uses relative imports for the utils package. Apache 2.0 license is in `vendor/gemma-v1`.
- Model: [Gemma 4 E2B web variant](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/blob/c6a1202a829ddd234650c1adaebfa7215c935c8b/gemma-4-E2B-it-web.litertlm), pinned to the upstream revision and verified for expected byte length before committing the download.

For the existing water app’s release behavior and storage safeguards, see [Water logger update design](WATER-UPDATES.md).
