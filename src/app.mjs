import { accessHousehold, accessIndbCatalog, accessUsdaCatalog } from "./storage.mjs?v=3";
import { nutrients, meals, units, scaleNutrition, totalNutrition, dayKey, timeKey } from "./nutrition.mjs?v=1";

import { parseNutritionLabel, portionFactor } from "./label.mjs?v=1";
import { readLabelPhoto } from "./ocr.mjs?v=1";

import { canRunGemma, gemmaReady, downloadGemma, summarizeWithGemma, removeGemma } from "./gemma.mjs?v=1";

import { starterFoods } from "./starter-foods.mjs?v=2";
import { everydayFoods } from "./everyday-foods.mjs?v=1";

import { readIndbWorkbook, workbookUrl, databankUrl } from "./indb.mjs?v=1";

import { shiftDay, dailyCalories, chartRange, chartDays } from "./history.mjs?v=1";

import { asUsdaFoods, downloadUsdaFoods } from "./usda.mjs?v=1";

const bundledFoods = [...starterFoods, ...everydayFoods];
const root = document.querySelector("#wh-food");
const get = (selector) => root.querySelector(selector);
const dialog = get("dialog");
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const normalizeFood = (value) => value.toLowerCase().replace(/rajmah/g, "rajma").replace(/daal|dhal/g, "dal")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const fmt = (value) => value == null ? "—" : number.format(value);
const esc = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);
const historyDateFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const chartDateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const dateAtNoon = (date) => new Date(date + "T12:00");
const historyDate = (date) => historyDateFormat.format(dateAtNoon(date));
const labelDate = (date) => date === dayKey() ? "Today" : historyDate(date);
const id = () => crypto.randomUUID();
let state;
let indbFoods = [];
let usdaFoods = new Map();
let downloadingUsda = false;
let profileId = "profile-1";
let day = dayKey();
let page = "diary";
let saving = false;
let draft;
let installPrompt;
let timeline;
let dateSwipe;

const profileName = (profile = profileId) => state.profiles.find((person) => person.id === profile).name;
const entriesFor = (profile = profileId, date = day) => state.entries
  .filter((entry) => entry.profileId === profile && entry.day === date)
  .sort((a, b) => a.time.localeCompare(b.time));
const status = (message) => { get(".wh-status").textContent = message; };
const heading = (title, subtitle, action = "") =>
  `<div class="wh-heading"><div><p class="wh-kicker">${esc(subtitle)}</p><h1>${title}<span>.</span></h1></div>${action}</div>`;

function renderMeals(entries) {
  return meals.map((meal) => {
    const rows = entries.filter((entry) => entry.meal === meal);
    return `<div class="wh-meal"><div class="wh-row"><h2>${meal}</h2><button data-add="${meal}" aria-label="Add food to ${meal}">+ Add</button></div>
      ${rows.map((entry) => `<button class="wh-entry wh-row" data-entry="${esc(entry.id)}"><span>${esc(entry.name)}
      <small>· ${fmt(entry.amount)} ${esc(entry.unit)} · ${entry.time}</small></span>
      <span>${fmt(entry.nutrition.kcal)} kcal ›</span></button>`).join("")}</div>`;
  }).join("");
}

function foodById(id) {
  return state.foods.find((food) => food.id === id) ?? bundledFoods.find((food) => food.id === id)
    ?? indbFoods.find((food) => food.id === id) ?? usdaFoods.get(id);
}

function matchingFoods(term = "") {
  const owned = new Set(state.foods.map((food) => food.id));
  const curated = [...state.foods, ...[...bundledFoods, ...indbFoods].filter((food) => !owned.has(food.id))];
  const claimed = new Set(curated.map((food) => food.id));
  const normalized = normalizeFood(term);
  const words = normalized.split(/\s+/);
  const matches = (text) => words.every((word) => text.includes(word));
  const direct = curated.filter((food) => matches(normalizeFood(food.name + " " + (food.aliases ?? ""))));
  const exact = [], leading = [], others = [];
  for (const food of usdaFoods.values()) {
    if (claimed.has(food.id) || !matches(food.searchText)) continue;
    if (food.searchText === normalized) exact.push(food);
    else if (food.searchText.startsWith(normalized)) leading.push(food);
    else others.push(food);
  }
  return [...direct, ...exact, ...leading, ...others];
}

function foodBasis(food) {
  return fmt(food.nutrition.kcal) + " kcal per " + esc(food.unit) +
    (food.grams ? " · " + food.grams + " g reference" + (food.sourceUnit ? " · " + esc(food.sourceUnit) : "")
      : food.sourceUnit ? " · INDB " + esc(food.sourceUnit) : "");
}

function resultsHint(count) {
  return count > 45 ? `<p class="wh-muted">Showing 45 of ${fmt(count)} foods. Search to narrow the list.</p>` : "";
}

function renderLibrary(term = "") {
  const foods = matchingFoods(term);
  get(".wh-list").innerHTML = foods.length ? foods.slice(0, 45).map((food) =>
    `<div class="wh-row"><button data-food="${esc(food.id)}"><b>${esc(food.name)}</b><small>${foodBasis(food)}</small></button>
    <button data-edit-food="${esc(food.id)}" aria-label="Edit ${esc(food.name)}">Edit</button></div>`
  ).join("") + resultsHint(foods.length) : '<p class="wh-muted">No matches. Scan a label or add a food.</p>';
}

function render() {
  get(".wh-profiles").innerHTML = state.profiles.map(({ id, name }) =>
    `<button data-person="${esc(id)}" aria-pressed="${id === profileId}"><span class="wh-avatar" aria-hidden="true">${esc(Array.from(name)[0])}</span><span>${esc(name)}</span></button>`
  ).join("");
  root.querySelectorAll("[data-page]").forEach((button) => {
    if (button.dataset.page === page) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  const main = get(".wh-main");
  if (page === "library") {
    main.innerHTML = heading("Food library", "Shared by your household", '<div class="wh-actions"><button class="wh-primary" data-scan>Scan label</button><button data-new>Add New Food</button></div>') +
      `<div class="wh-panel"><label>Search foods<input type="search" data-search placeholder="Try fruit, amrood or moong"></label>
      <div class="wh-row wh-catalog-note"><small>${indbFoods.length ? fmt(indbFoods.length) + " INDB dishes on this device" : "Add more Indian home dishes"}</small>
        <button data-indb>Import Indian foods</button></div>
      <div class="wh-row wh-catalog-note"><small data-usda-note>${usdaFoods.size
        ? fmt(usdaFoods.size) + " USDA foods available offline"
        : "USDA SR Legacy · 7,793 foods"}</small>
        ${usdaFoods.size ? "" : `<button data-usda-download ${downloadingUsda ? "disabled" : ""}>${downloadingUsda ? "Downloading…" : "Download USDA foods"}</button>`}</div>
      <div class="wh-list"></div></div>`;
    renderLibrary();
    return;
  }
  const entries = entriesFor();
  if (page === "history") {
    renderHistory(main);
    return;
  }
  const totals = totalNutrition(entries);
  const recentEntries = state.entries.filter((entry) => entry.profileId === profileId).slice().reverse();
  const recent = [...new Set(recentEntries.map((entry) => entry.foodId))].filter(Boolean).slice(0, 3)
    .map((id) => {
      const food = foodById(id);
      const unit = recentEntries.find((entry) => entry.foodId === id)?.unit;
      return food ? portionFor(food, unit) : null;
    }).filter(Boolean);
  main.innerHTML = heading("Food diary", labelDate(day) + " · " + profileName()) +
    `<div class="wh-grid"><div class="wh-panel wh-summary"><h2>Calories logged</h2>
    <p class="wh-total">${fmt(totals.kcal.value)} <span class="wh-unit">kcal</span></p>
    ${renderMacros(totals, entries.length)}
    <div class="wh-quick">${recent.map((food) => `<button data-repeat="${esc(food.id)}" data-repeat-unit="${esc(food.unit)}">+1 ${esc(food.unit)} · ${esc(food.name)}<small> · Snacks</small></button>`).join("")}
    <button data-summary>Daily recap</button></div></div><div class="wh-panel">${renderMeals(entries)}</div></div>`;
}

function renderMacros(totals, entryCount) {
  const macros = nutrients.slice(1);
  return `<div class="wh-macros">${macros.map(([key, name]) => {
    const { value, missing } = totals[key];
    return `<span>${name} ${missing === entryCount && missing > 0 ? "—" : fmt(value) + " g"}${missing ? "*" : ""}</span>`;
  }).join("")}</div>
  ${macros.some(([key]) => totals[key].missing) ? '<small>* Some entries have missing macro values.</small>' : ""}`;
}

function renderHistory(main) {
  main.innerHTML = heading("History", profileName()) +
    `<div class="wh-history">
      <section class="wh-panel wh-history-date" data-swipe-date aria-label="Food log date">
        <button type="button" data-day-step="-1" aria-label="Previous day">‹</button>
        <div class="wh-history-day" aria-live="polite"><h2 data-history-date></h2><p data-history-total></p></div>
        <button type="button" data-day-step="1" aria-label="Next day">›</button>
        <label class="wh-calendar"><span aria-hidden="true">▦</span><input type="date" data-date aria-label="Choose log date"></label>
        <div data-history-macros aria-live="polite"></div>
      </section>
      <section class="wh-panel wh-history-chart" aria-labelledby="wh-calories-by-day">
        <h2 id="wh-calories-by-day">Calories by day</h2>
        <div class="wh-chart-scroll" data-history-chart role="group" aria-label="Scrollable daily calorie bars"></div>
      </section>
      <div class="wh-panel" data-history-meals></div>
    </div>`;
  timeline = chartRange(day, dayKey());
  const chart = get("[data-history-chart]");
  chart.addEventListener("scroll", extendHistoryChart, { passive: true });
  updateHistory();
}

function updateHistory() {
  const today = dayKey();
  const entries = entriesFor();
  const totals = totalNutrition(entries);
  get("[data-history-date]").textContent = historyDate(day);
  get("[data-history-total]").textContent = entries.length
    ? fmt(totals.kcal.value) + " kcal logged" : "No food logged";
  get("[data-history-macros]").innerHTML = renderMacros(totals, entries.length);
  get("[data-day-step='1']").disabled = day >= today;
  const input = get("[data-date]");
  input.max = today;
  input.value = day;
  get("[data-history-meals]").innerHTML = renderMeals(entries);
  if (!timeline || day < timeline.start || day > timeline.end || timeline.end > today) {
    timeline = chartRange(day, today);
  }
  const focusedBar = document.activeElement?.hasAttribute("data-chart-day");
  drawHistoryChart();
  const selected = get("[data-chart-day][aria-pressed='true']");
  if (selected) {
    const chart = get("[data-history-chart]");
    const chartBounds = chart.getBoundingClientRect(), barBounds = selected.getBoundingClientRect();
    if (barBounds.left < chartBounds.left || barBounds.right > chartBounds.right) {
      chart.scrollLeft += barBounds.left - chartBounds.left - (chart.clientWidth - barBounds.width) / 2;
    }
    if (focusedBar) selected.focus({ preventScroll: true });
  }
}

function drawHistoryChart(calories = dailyCalories(state.entries, profileId)) {
  const chart = get("[data-history-chart]");
  const bars = chartDays(timeline, calories);
  const max = Math.max(1, ...bars.map(({ value }) => value));
  chart.innerHTML = bars.map(({ day: date, value, logged }) => {
    const accessible = historyDate(date) + (logged ? ", " + fmt(value) + " kcal" : ", no food logged");
    return `<button type="button" class="wh-chart-bar" data-chart-day="${date}" aria-pressed="${date === day}" aria-label="${esc(accessible)}">
      <span class="wh-chart-number" aria-hidden="true">${logged ? fmt(value) : "—"}</span>
      <span class="wh-chart-track" aria-hidden="true">${logged ? `<span class="wh-chart-fill" style="height:${Math.max(3, value / max * 100)}%"></span>` : ""}</span>
      <span class="wh-chart-date" aria-hidden="true">${esc(chartDateFormat.format(dateAtNoon(date)))}</span>
    </button>`;
  }).join("");
}

function extendHistoryChart(event) {
  const chart = event.currentTarget;
  const left = chart.scrollLeft;
  const width = chart.scrollWidth;
  const atLeft = left <= 2, atRight = width - chart.clientWidth - left <= 2;
  if (!atLeft && !atRight) return;
  const today = dayKey();
  const calories = dailyCalories(state.entries, profileId);
  const earliest = [...calories.keys(), shiftDay(today, -27)].sort()[0];
  if (atLeft && timeline.start > earliest) {
    timeline.start = [earliest, shiftDay(timeline.start, -14)].sort()[1];
    drawHistoryChart(calories);
    chart.scrollLeft = left + chart.scrollWidth - width;
  } else if (atRight && timeline.end < today) {
    timeline.end = [today, shiftDay(timeline.end, 14)].sort()[0];
    drawHistoryChart(calories);
    chart.scrollLeft = left;
  }
}

function showHistoryDay(candidate) {
  if (page !== "history" || candidate > dayKey() || candidate === day) return;
  day = candidate;
  updateHistory();
}

root.addEventListener("pointerdown", (event) => {
  const card = event.target.closest("[data-swipe-date]");
  if (!card || event.target.closest("button, label, input") || event.pointerType === "mouse" || !event.isPrimary) return;
  dateSwipe = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  card.setPointerCapture(event.pointerId);
});
root.addEventListener("pointerup", (event) => {
  if (dateSwipe?.pointer !== event.pointerId) return;
  const dx = event.clientX - dateSwipe.x, dy = event.clientY - dateSwipe.y;
  dateSwipe = undefined;
  if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
    showHistoryDay(shiftDay(day, dx < 0 ? -1 : 1));
  }
});
root.addEventListener("pointercancel", (event) => {
  if (dateSwipe?.pointer === event.pointerId) dateSwipe = undefined;
});

function present(title, body, nextDraft) {
  draft = nextDraft;
  get(".wh-dialog").innerHTML = `<div class="wh-row"><h2 id="wh-dialog-title">${esc(title)}</h2><button data-close aria-label="Close">×</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}

function nutritionFields(values = {}) {
  return `<div class="wh-pair">${nutrients.map(([key, title, unit]) =>
    `<label>${title} (${unit})<input name="${key}" type="number" min="0" max="10000" step="any"
      value="${values[key] ?? ""}" ${key === "kcal" ? "required" : 'placeholder="Optional"'}></label>`
  ).join("")}</div>`;
}

function selectMeal(selected) {
  return `<label>Meal<select name="meal">${meals.map((meal) =>
    `<option ${meal === selected ? "selected" : ""}>${meal}</option>`).join("")}</select></label>`;
}

function entryDetails(meal, date, time) {
  return selectMeal(meal) + `<div class="wh-pair"><label>Date<input name="day" type="date" value="${date}" max="${dayKey()}" required></label>
    <label>Time eaten<input name="time" type="time" value="${time}" required></label></div>`;
}

function foodEditor(food) {
  present(food ? "Edit food" : "Add food", `<form><label>Food name<input name="name" maxlength="60" value="${esc(food?.name ?? "")}" required></label>
    <label>Portion<select name="unit">${units.map((unit) => `<option value="${unit}" ${food?.unit === unit ? "selected" : ""}>1 ${unit}</option>`).join("")}</select></label>
    <p class="wh-muted">Nutrition for one portion</p>${nutritionFields(food?.nutrition)}<button class="wh-primary">Save food</button></form>`,
  { type: "food", id: food?.id });
}

const labelBases = [
  ["serving", "Per serving"], ["100g", "Per 100 g"],
  ["100ml", "Per 100 ml"], ["pack", "Per pack"]
];

function startScan() {
  present("Scan nutrition label", `<p class="wh-muted">Fill the photo with the nutrition table, including its serving size and column headings.</p>
    <div class="wh-fields">
      <label>Take a photo<input type="file" accept="image/*" capture="environment" data-label-photo></label>
      <label>Choose a photo<input type="file" accept="image/*" data-label-photo></label>
      <p data-scan-status role="status">Text recognition runs on this device.</p>
      <button data-new>Enter nutrition manually</button>
    </div>`, { type: "scan" });
}

async function scanPhoto(file) {
  if (!file || draft?.type !== "scan") return;
  const context = draft;
  const active = () => dialog.open && draft === context;
  const message = (text) => { if (active()) get("[data-scan-status]").textContent = text; };
  const inputs = get(".wh-dialog").querySelectorAll('input[type="file"]');
  inputs.forEach((input) => { input.disabled = true; });
  message("Preparing the scanner. First use may download its files…");
  try {
    const text = await readLabelPhoto(file, message);
    if (active()) reviewScan(text);
  } catch (error) {
    message("Couldn’t read this photo. Try another photo online or enter nutrition manually.");
  } finally {
    if (active()) inputs.forEach((input) => { input.value = ""; input.disabled = false; });
  }
}

function reviewScan(text) {
  const columns = parseNutritionLabel(text);
  const multi = columns.length > 1;
  const initial = multi ? undefined : columns[0];
  const found = columns.some(({ nutrition }) => Object.values(nutrition).some((value) => value != null));
  const columnLabel = ({ basis }, index) =>
    "Column " + (index + 1) + (basis ? " · " + labelBases.find(([value]) => value === basis)[1] : "");
  present("Review nutrition", `<form><label>Food name<input name="name" maxlength="60" required></label>
    ${multi ? `<label>Column to use<select name="column"><option value="">Choose a column or enter values manually</option>
      ${columns.map((column, index) => `<option value="${index}">${columnLabel(column, index)}</option>`).join("")}</select></label>` : ""}
    <label>Values on the label are<select name="basis" required><option value="">Confirm the label basis</option>
      ${labelBases.map(([value, label]) => `<option value="${value}" ${initial?.basis === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
    <p class="wh-muted">${found ? "Check the numbers against the label before saving." : "No nutrition values could be read reliably. Enter them below or try another photo."}</p>
    ${nutritionFields(initial?.nutrition)}
    <div class="wh-pair"><label>Save as one<select name="unit">${units.map((unit) => `<option>${unit}</option>`).join("")}</select></label>
      <label><span data-quantity-label>Amount in one portion</span><input name="quantity" type="number" min="0.001" max="10000" step="any" required></label></div>
    <small>For a label serving of two biscuits, enter 0.5 label servings to save one piece.</small>
    <p class="wh-muted" data-scan-preview aria-live="polite"></p>
    ${text ? `<details><summary>Text read from the photo</summary><pre class="label-text">${esc(text)}</pre></details>` : ""}
    <button class="wh-primary">Save food</button><button type="button" data-scan>Scan again</button></form>`,
  { type: "scan-review", columns });
  updateScanPreview(get(".wh-dialog form"));
}

function updateScanPreview(form) {
  const basis = form.elements.basis.value;
  const unit = form.elements.unit.value;
  const labels = { "100g": "Grams", "100ml": "Millilitres", serving: "Label servings", pack: "Packs" };
  get("[data-quantity-label]").textContent = basis ? labels[basis] + " in one " + unit : "Amount in one " + unit;
  const quantity = form.elements.quantity.valueAsNumber;
  const kcal = form.elements.kcal.valueAsNumber;
  const preview = get("[data-scan-preview]");
  if (!basis || !Number.isFinite(kcal) || !Number.isFinite(quantity) || quantity <= 0) {
    preview.textContent = "";
    return;
  }
  const values = scaleNutrition(readNutrition(new FormData(form)), portionFactor(basis, quantity));
  preview.textContent = "Per " + unit + " · " + nutrients
    .filter(([key]) => values[key] != null)
    .map(([key, name, measure]) => fmt(values[key]) + " " + measure + (key === "kcal" ? "" : " " + name.toLowerCase()))
    .join(" · ");
}

function applyLabelColumn(form) {
  const selected = form.elements.column.value;
  const column = selected === "" ? null : draft.columns[Number(selected)];
  form.elements.basis.value = column?.basis ?? "";
  form.elements.quantity.value = "";
  for (const [key] of nutrients) form.elements[key].value = column?.nutrition[key] ?? "";
  updateScanPreview(form);
}

function loadUsdaRows(rows) {
  usdaFoods = new Map(asUsdaFoods(rows).map((food) => [
    food.id, { ...food, searchText: normalizeFood(food.name) }
  ]));
}

async function addUsdaCatalog() {
  if (downloadingUsda || usdaFoods.size) return;
  downloadingUsda = true;
  const button = get("[data-usda-download]");
  button.disabled = true;
  button.textContent = "Downloading…";
  status("Downloading the USDA catalog…");
  try {
    const rows = await downloadUsdaFoods();
    await accessUsdaCatalog(rows);
    loadUsdaRows(rows);
    if (page === "library") {
      const term = get("[data-search]").value;
      get("[data-usda-download]")?.remove();
      get("[data-usda-note]").textContent = fmt(usdaFoods.size) + " USDA foods available offline";
      renderLibrary(term);
    }
    status(fmt(usdaFoods.size) + " USDA foods are ready to search offline.");
  } catch (error) {
    status(navigator.onLine ? error.message : "Go online to download the USDA catalog once.");
  } finally {
    downloadingUsda = false;
    const control = get("[data-usda-download]");
    if (control) {
      control.disabled = false;
      control.textContent = "Download USDA foods";
    }
  }
}

function showIndbImport() {
  present("Import Indian foods", `<p class="wh-muted">Download the Indian Nutrient Databank workbook from Anuvaad, then choose the downloaded .xlsx file. Wellhouse reads it on this device.</p>
    <div class="wh-fields"><a href="${workbookUrl}" target="_blank" rel="noopener noreferrer">Download INDB workbook ↗</a>
      <label>Choose INDB workbook<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-indb-file></label>
      <p data-indb-status role="status"></p></div>`, { type: "indb-import" });
}

async function importIndb(input) {
  const context = draft;
  if (!input.files?.[0] || context?.type !== "indb-import" || saving) return;
  input.disabled = true;
  const notice = get("[data-indb-status]");
  notice.textContent = "Reading recipes…";
  try {
    const recipes = await readIndbWorkbook(input.files[0]);
    if (!dialog.open || draft !== context) return;
    indbFoods = await accessIndbCatalog(recipes);
    if (dialog.open && draft === context) dialog.close();
    render();
    status(fmt(indbFoods.length) + " Indian dishes are ready to search offline.");
  } catch (error) {
    notice.textContent = error.message || "Couldn’t import this workbook.";
  } finally {
    input.value = "";
    input.disabled = false;
  }
}

function portionFor(food, unit) {
  const variant = food.variants?.find((option) => option.unit === unit);
  return variant ? { ...food, ...variant } : food;
}

function picker(meal) {
  present("Log food", `<p class="wh-muted">${esc(profileName())} · ${esc(labelDate(day))} · ${meal}</p>
  <div class="wh-fields"><label>Search foods<input type="search" data-picker-search></label>
  <div class="wh-list" data-picker-foods></div>
  <button data-quick="${meal}">Enter a one-off food</button>
  <button data-scan>Scan a label</button><button data-new>+ Add New to Library</button></div>`, { type: "picker", meal });
  renderPickerFoods();
}

function renderPickerFoods(term = "") {
  const foods = matchingFoods(term);
  get("[data-picker-foods]").innerHTML = foods.length ? foods.slice(0, 45).map((food) =>
    `<button data-food="${esc(food.id)}" data-meal="${draft.meal}"><b>${esc(food.name)}</b>
    <small>${foodBasis(food)}</small></button>`).join("") + resultsHint(foods.length) : '<p class="wh-muted">No matching foods.</p>';
}

function entryEditor(meal, entry) {
  present(entry ? "Edit entry" : "One-off food", `<p class="wh-muted">${esc(profileName())}</p><form>
    <label>Food name<input name="name" maxlength="60" value="${esc(entry?.name ?? "")}" required></label>
    ${entryDetails(meal, entry?.day ?? day, entry?.time ?? timeKey())}
    <p class="wh-muted">Nutrition for the full amount eaten</p>${nutritionFields(entry?.nutrition)}
    <button class="wh-primary">${entry ? "Save changes" : "Log food"}</button>
    ${entry ? '<button type="button" data-delete>Delete entry</button>' : ""}</form>`,
  { type: "entry", entry, profileId });
}

function portions(food, meal) {
  present(food.name, `<p class="wh-muted"><span data-portion-basis>${foodBasis(food)}</span>.
    ${food.fdcId ? `<a href="https://fdc.nal.usda.gov/food-details/${food.fdcId}/nutrients" target="_blank" rel="noopener noreferrer">USDA estimate</a>` : food.source === "indb" ? `<a href="${databankUrl}" target="_blank" rel="noopener noreferrer">INDB recipe estimate</a>` : ""}</p><form>
    ${entryDetails(meal, day, timeKey())}
    ${food.variants ? `<label>Portion type<select name="portion-unit">${food.variants.map((option) =>
      `<option value="${esc(option.unit)}" ${option.unit === food.unit ? "selected" : ""}>${esc(option.unit)}${option.grams ? " (" + option.grams + " g)" : option.sourceUnit ? " (" + esc(option.sourceUnit) + ")" : ""}</option>`).join("")}</select></label>` : ""}
    <div class="wh-fields">${state.profiles.map((person) => {
      const checked = person.id === profileId;
      return `<div class="wh-person"><label><input type="checkbox" name="person" value="${esc(person.id)}" ${checked ? "checked" : ""}>${esc(person.name)}</label>
      <label><span data-portion-unit>${esc(food.unit)}</span><input name="amount-${esc(person.id)}" type="number" min="0.01" max="100" step="0.01" value="1" ${checked ? "required" : "disabled"}></label>
      <output data-portion="${esc(person.id)}"></output></div>`;
    }).join("")}</div><button class="wh-primary" data-save-portions>Log food</button></form>`,
  { type: "portions", food });
  updatePortions();
}

function updatePortions() {
  const food = portionFor(draft.food, get('[name="portion-unit"]')?.value);
  get("[data-portion-basis]").innerHTML = foodBasis(food);
  dialog.querySelectorAll("[data-portion-unit]").forEach((label) => { label.textContent = food.unit; });
  let count = 0;
  for (const choice of dialog.querySelectorAll('input[name="person"]')) {
    const input = dialog.querySelector(`[name="amount-${choice.value}"]`);
    const output = dialog.querySelector(`[data-portion="${choice.value}"]`);
    input.disabled = !choice.checked;
    input.required = choice.checked;
    output.textContent = choice.checked && input.value ? fmt(Number(input.value) * food.nutrition.kcal) + " kcal" : "—";
    count += Number(choice.checked);
  }
  const button = get("[data-save-portions]");
  button.textContent = "Log for " + count + (count === 1 ? " person" : " people");
  button.disabled = count === 0 || saving;
}

async function save(update, message) {
  if (saving) return;
  saving = true;
  const submit = dialog.querySelector('form button:not([type="button"])');
  if (submit) submit.disabled = true;
  try {
    state = await accessHousehold(update);
    if (dialog.open) dialog.close();
    render();
    status(message);
  } catch (error) {
    status("Couldn’t save. " + error.message);
    if (dialog.open) {
      let notice = dialog.querySelector("[data-error]");
      if (!notice) {
        notice = document.createElement("p");
        notice.dataset.error = "";
        notice.setAttribute("role", "alert");
        get(".wh-dialog").append(notice);
      }
      notice.textContent = "Couldn’t save. " + error.message;
    }
  } finally {
    saving = false;
    if (submit) submit.disabled = false;
  }
}

function readNutrition(form) {
  return Object.fromEntries(nutrients.map(([key]) => [
    key, form.get(key) === "" ? null : Number(form.get(key))
  ]));
}

function newLog(food, person, amount, date, time, meal, batchId) {
  return { id: id(), batchId, profileId: person, day: date, time, meal,
    foodId: food.id, name: food.name, unit: food.unit, amount,
    nutrition: scaleNutrition(food.nutrition, amount) };
}

function showDailyRecap() {
  const entries = entriesFor();
  const totals = totalNutrition(entries);
  const incomplete = entries.filter(({ nutrition }) => nutrients.some(([key]) => nutrition[key] == null)).length;
  const facts = {
    entries: entries.length,
    recordedTotals: Object.fromEntries(nutrients.map(([key]) => [key, {
      amount: Math.round(totals[key].value * 10) / 10,
      missingEntries: totals[key].missing
    }])),
    loggedMealCounts: Object.fromEntries(meals.map((meal) => [meal, entries.filter((entry) => entry.meal === meal).length])),
    entriesWithIncompleteMacros: incomplete
  };
  const recap = entries.length
    ? `<p>${esc(profileName())} logged ${entries.length} ${entries.length === 1 ? "entry" : "entries"} totaling ${fmt(totals.kcal.value)} kcal.</p>
       <p class="wh-muted">${incomplete ? incomplete + " entries have incomplete macros." : "All entries have calories, protein, carbs, and fat."}</p>`
    : "<p>Log a meal or snack to see a recap.</p>";
  present("Daily recap", recap + `<section class="wh-fields" aria-label="On-device Gemma">
    <h3>Gemma · Offline summary</h3>
    <p class="wh-muted" data-gemma-description>Checking model availability…</p>
    <p data-gemma-result hidden></p>
    <p data-gemma-status role="status" hidden></p>
    <div class="wh-actions">
      <button class="wh-primary" data-gemma-download hidden>Download Gemma (2 GB)</button>
      <button class="wh-primary" data-gemma-summarize hidden>Summarize my day</button>
      <button data-gemma-stop hidden>Cancel</button>
      <button data-gemma-remove hidden>Remove model</button>
    </div></section>`, { type: "recap", facts, ready: false });
  refreshGemma(draft);
}

const recapOpen = (context) => dialog.open && draft === context;
function recapStatus(message) {
  const statusNode = get("[data-gemma-status]");
  statusNode.hidden = !message;
  statusNode.textContent = message;
}

async function refreshGemma(context) {
  try {
    context.ready = await gemmaReady();
  } catch {
    if (recapOpen(context)) recapStatus("Couldn’t read the model storage on this device.");
  }
  if (!recapOpen(context)) return;
  get("[data-gemma-description]").textContent = !canRunGemma()
    ? "Offline Gemma requires Chrome with WebGPU and local file storage. The regular recap is available above."
    : context.ready ? "The model is on this device. Diary data stays here."
    : "Optional one-time download over Wi-Fi. The model generates recaps on this device.";
  get("[data-gemma-download]").hidden = !canRunGemma() || context.ready;
  get("[data-gemma-summarize]").hidden = !context.ready || !context.facts.entries;
  get("[data-gemma-remove]").hidden = !context.ready;
  get("[data-gemma-stop]").hidden = true;
}

async function runGemmaAction(action) {
  const context = draft;
  if (context?.type !== "recap" || context.operation) return;
  const operation = new AbortController();
  context.operation = operation;
  const statusUpdate = (message) => { if (recapOpen(context)) recapStatus(message); };
  const result = get("[data-gemma-result]");
  result.hidden = true;
  for (const selector of ["download", "summarize", "remove"]) get("[data-gemma-" + selector + "]").hidden = true;
  get("[data-gemma-stop]").hidden = action === "remove";
  try {
    if (action === "download") {
      statusUpdate("Preparing the download…");
      await downloadGemma(operation.signal, statusUpdate);
      statusUpdate("Gemma is ready to use offline.");
    } else if (action === "summary") {
      statusUpdate("Starting Gemma…");
      const summary = await summarizeWithGemma(context.facts, operation.signal, statusUpdate);
      if (recapOpen(context)) {
        result.textContent = summary;
        result.hidden = false;
        recapStatus("");
      }
    } else {
      await removeGemma();
      statusUpdate("Model removed. Your diary is unchanged.");
    }
  } catch (error) {
    statusUpdate(operation.signal.aborted ? "Cancelled." : error.message);
  } finally {
    context.operation = undefined;
    if (recapOpen(context)) await refreshGemma(context);
  }
}

dialog.addEventListener("close", () => {
  if (draft?.type === "recap") draft.operation?.abort();
});

root.addEventListener("click", (event) => {
  if (event.target.matches("[data-date]") && typeof event.target.showPicker === "function") {
    try { event.target.showPicker(); } catch { /* Native input remains available. */ }
  }
  const button = event.target.closest("button");
  if (!button || !state || saving) return;
  const data = button.dataset;
  if (data.close !== undefined) dialog.close();
  if (data.page) {
    page = data.page;
    if (page === "diary") day = dayKey();
    render();
  }
  if (data.person) {
    profileId = data.person;
    render();
    get(`[data-person="${profileId}"]`).focus();
  }
  if (data.profiles !== undefined) {
    present("Household names", `<form>${state.profiles.map(({ name, id }, index) =>
      `<label>Profile ${index + 1}<input name="${id}" maxlength="24" required value="${esc(name)}"></label>`
    ).join("")}<button class="wh-primary">Save names</button></form>`, { type: "profiles" });
  }
  if (data.dayStep) showHistoryDay(shiftDay(day, Number(data.dayStep)));
  if (data.chartDay) showHistoryDay(data.chartDay);
  if (data.scan !== undefined) startScan();
  if (data.indb !== undefined) showIndbImport();
  if (data.usdaDownload !== undefined) addUsdaCatalog();
  if (data.new !== undefined || data.editFood) foodEditor(foodById(data.editFood));
  if (data.add) picker(data.add);
  if (data.quick) entryEditor(data.quick);
  if (data.food) portions(foodById(data.food), data.meal || "Snacks");
  if (data.entry) {
    const entry = state.entries.find(({ id }) => id === data.entry);
    entryEditor(entry.meal, entry);
  }
  if (data.delete !== undefined && draft?.entry) {
    const entryId = draft.entry.id;
    save((fresh) => { fresh.entries = fresh.entries.filter(({ id }) => id !== entryId); }, "Entry deleted.");
  }
  if (data.repeat) {
    const food = portionFor(foodById(data.repeat), data.repeatUnit);
    const log = newLog(food, profileId, 1, dayKey(), timeKey(), "Snacks", id());
    save((fresh) => fresh.entries.push(log), "Logged one " + food.unit + " for " + profileName() + ".");
  }
  if (data.summary !== undefined) showDailyRecap();
  if (data.gemmaDownload !== undefined) runGemmaAction("download");
  if (data.gemmaSummarize !== undefined) runGemmaAction("summary");
  if (data.gemmaStop !== undefined) draft?.operation?.abort();
  if (data.gemmaRemove !== undefined) runGemmaAction("remove");
});

root.addEventListener("input", (event) => {
  if (event.target.matches("[data-search]")) renderLibrary(event.target.value);
  if (event.target.matches("[data-picker-search]") && draft?.type === "picker") renderPickerFoods(event.target.value);
  if (dialog.open && draft?.type === "portions") updatePortions();
  if (dialog.open && draft?.type === "scan-review" && event.target.form) updateScanPreview(event.target.form);
});
root.addEventListener("change", (event) => {
  if (event.target.matches("[data-indb-file]")) importIndb(event.target);
  if (event.target.matches("[data-label-photo]")) scanPhoto(event.target.files?.[0]);
  if (dialog.open && draft?.type === "scan-review") {
    if (event.target.name === "column") applyLabelColumn(event.target.form);
    if (event.target.name === "basis") {
      event.target.form.elements.quantity.value = "";
      updateScanPreview(event.target.form);
    }
  }
  if (event.target.matches("[data-date]") && event.target.validity.valid && event.target.value) {
    showHistoryDay(event.target.value);
  }
});
root.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!draft || saving) return;
  const form = new FormData(event.target);
  const name = form.get("name")?.trim();
  if (form.has("name") && !name) {
    const input = event.target.elements.name;
    input.setCustomValidity("Enter a name.");
    input.reportValidity();
    input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
    return;
  }
  if (draft.type === "profiles") {
    const names = state.profiles.map(({ id, name }) => form.get(id).trim() || name);
    save((fresh) => fresh.profiles.forEach((person, index) => { person.name = names[index]; }), "Names saved.");
    return;
  }
  if (draft.type === "food" || draft.type === "scan-review") {
    const existingId = draft.id;
    const values = readNutrition(form);
    const nutrition = draft.type === "scan-review"
      ? scaleNutrition(values, portionFactor(form.get("basis"), Number(form.get("quantity"))))
      : values;
    const food = { id: existingId ?? id(), name, unit: form.get("unit"), nutrition };
    save((fresh) => {
      const existing = fresh.foods.find((item) => item.id === existingId);
      if (existing) Object.assign(existing, food);
      else fresh.foods.push(food);
    }, "Saved to the shared library.");
    return;
  }
  const date = form.get("day"), time = form.get("time"), meal = form.get("meal");
  if (date === dayKey() && time > timeKey()) {
    const input = event.target.elements.time;
    input.setCustomValidity("Choose a time that has already passed.");
    input.reportValidity();
    event.target.addEventListener("input", () => input.setCustomValidity(""), { once: true });
    return;
  }
  if (draft.type === "entry") {
    const prior = draft.entry;
    const entry = { ...(prior ?? { id: id(), amount: 1, unit: "serving", profileId: draft.profileId }),
      name, day: date, time, meal, nutrition: readNutrition(form) };
    save((fresh) => {
      const existing = fresh.entries.find((item) => item.id === entry.id);
      if (prior && !existing) throw new Error("This entry was removed in another window.");
      if (existing) Object.assign(existing, entry);
      else fresh.entries.push(entry);
    }, "Diary updated.");
    return;
  }
  if (draft.type === "portions") {
    const recipients = form.getAll("person");
    if (!recipients.length) return;
    const batchId = id();
    const food = portionFor(draft.food, form.get("portion-unit"));
    const logs = recipients.map((person) =>
      newLog(food, person, Number(form.get("amount-" + person)), date, time, meal, batchId));
    save((fresh) => fresh.entries.push(...logs), "Logged for " + recipients.map(profileName).join(", ") + ".");
  }
});

document.addEventListener("visibilitychange", async () => {
  if (document.hidden || dialog.open || saving || !state) return;
  try {
    [state, indbFoods] = await Promise.all([accessHousehold(), accessIndbCatalog()]);
    if (page === "diary") day = dayKey();
    render();
  } catch (error) {
    status(error.message);
  }
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => status("Offline installation requires HTTPS or localhost."));
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  get("#install").hidden = false;
});
get("#install").addEventListener("click", async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = undefined;
  get("#install").hidden = true;
  await prompt.prompt();
});
window.addEventListener("appinstalled", () => { get("#install").hidden = true; });

try {
  const [household, recipes, usdaRows] = await Promise.all([accessHousehold(), accessIndbCatalog(), accessUsdaCatalog()]);
  state = household;
  indbFoods = recipes;
  loadUsdaRows(usdaRows);
  render();
} catch (error) {
  get(".wh-main").textContent = "Couldn’t open the food diary. " + error.message;
}
