# Wellhouse Food

This is the initial working v2 build. It starts with four empty profiles. The household shares a food library while each person has a separate timestamped diary. Foods can be saved per katori, plate, piece, or serving. The diary can log different amounts for several people in one action. Recents offers one-tap repeat logging into Snacks. History supports past-day selection, edits, and individual deletion. A basic daily recap is calculated locally.

## Preview on this Mac

From the Wellhouse Food folder, run:

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Open [Wellhouse Food on localhost](http://127.0.0.1:8766/) in Chrome. Keep using the same address to see existing test data. Browser modules and offline installation use a local server or HTTPS.

Food has a dedicated IndexedDB database, manifest ID, and cache prefix. Deployment should use a separate path or origin with a dedicated service worker scope. The water logger keeps its existing deployment.

## Scan a nutrition label

Open **Library → Scan label** and take or choose a clear photo of an English-language nutrition table. The first scan downloads the text reader and its language data. Scanning runs locally and the photo stays in memory until the scan finishes. Wellhouse can reuse cached scanner files offline after the first successful scan.

Check the values for calories, protein, total carbohydrates, and total fat in the review form. If a label has several columns, choose one and confirm its basis. For values per 100 g or 100 ml, enter how many grams or millilitres are in your saved household portion. For values per serving, enter the fraction or number of printed servings in one saved portion. For example, when one serving is two biscuits, enter 0.5 servings to save one piece. Missing macros stay blank. Manual entry remains available.

The OCR bundle includes Tesseract.js 6.0.1, Tesseract.js-core 6.0.0 (LSTM and SIMD LSTM browser builds), and English trained data from tessdata_fast 4.1.0. Their licenses are in `vendor/ocr-v1`.

## Next work

Gemma E2B integration is pending. In a future Gemma adapter, feed a small payload of calculated, active-profile totals into an optional offline runtime. Keep the runtime and its model files outside the app shell precache. Test the PWA path on the Pixel 9a for download, memory, reopen behavior, and airplane-mode latency before committing to it. Preserve the deterministic recap as a fallback.

For the existing water app’s release behavior and storage safeguards, see [Water logger update design](WATER-UPDATES.md).
