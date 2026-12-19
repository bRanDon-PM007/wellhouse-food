# Wellhouse Food

This is the initial working v2 build. It starts with four empty profiles. The household shares a food library while each person has a separate timestamped diary. Foods can be saved per katori, plate, piece, or serving. The diary can log different amounts for several people in one action. Recents offers one-tap repeat logging into Snacks. History supports past-day selection, edits, and individual deletion. A basic daily recap is calculated locally.

## Preview on this Mac

From the Wellhouse Food folder, run:

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Open [Wellhouse Food on localhost](http://127.0.0.1:8766/) in Chrome. Keep using the same address to see existing test data. Browser modules and offline installation use a local server or HTTPS.

Food has a dedicated IndexedDB database, manifest ID, and cache prefix. Deployment should use a separate path or origin with a dedicated service worker scope. The water logger keeps its existing deployment.

## Next work

Label capture and OCR, the review step that distinguishes per serving from per 100 g, and Gemma E2B integration are pending. The current food form accepts manual values. In a future Gemma adapter, feed a small payload of calculated, active-profile totals into an optional offline runtime. Keep the runtime and its model files outside the app shell precache. Test the PWA path on the Pixel 9a for download, memory, reopen behavior, and airplane-mode latency before committing to it. Preserve the deterministic recap as a fallback.

For the existing water app’s release behavior and storage safeguards, see [Water logger update design](WATER-UPDATES.md).
