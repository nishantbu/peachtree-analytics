// Shared helpers for every dashboard page: formatting, tables, KPIs, theme, chart colours.
// Rule carried from the production tool: an unknown renders blank, never as 0.

const blank = v => v === null || v === undefined || Number.isNaN(v);
const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const money = v => blank(v) ? "" : (v < 0 ? "-$" : "$") + nf0.format(Math.abs(v));
export const num = v => blank(v) ? "" : nf0.format(v);
export const pct = v => blank(v) ? "" : `${Number(v).toFixed(1)}%`;
export const date = v => blank(v) ? "" : new Date(v + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const compact = v => blank(v) ? "" : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);

export async function loadData() {
  const r = await fetch("./data.json", { cache: "no-cache" });
  if (!r.ok) throw new Error(`data.json: HTTP ${r.status}`);
  return r.json();
}

export function filterRows(rows, cols, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(r => cols.some(c => String(r[c.key] ?? "").toLowerCase().includes(q)));
}

export function sortRows(rows, key, dir) {
  return [...rows].sort((a, b) => {
    const x = a[key], y = b[key];
    if (blank(x) || x === "") return 1;
    if (blank(y) || y === "") return -1;
    return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * dir;
  });
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// cols: [{key, label, fmt?, num?, html?}]. fmt returns text; html returns trusted markup built here.
export function table(el, rows, cols, { search, filter } = {}) {
  let sortKey = null, dir = 1;
  const render = () => {
    let r = filterRows(filter ? rows.filter(filter) : rows, cols, search?.value);
    if (sortKey) r = sortRows(r, sortKey, dir);
    el.innerHTML = `<table><thead><tr>${cols.map(c =>
      `<th class="${c.num ? "n" : ""}" aria-sort="${c.key === sortKey ? (dir > 0 ? "ascending" : "descending") : "none"}">` +
      `<button data-k="${c.key}">${esc(c.label)}</button></th>`).join("")}</tr></thead><tbody>${
      r.map(row => `<tr>${cols.map(c => `<td class="${c.num ? "n" : ""}">${
        c.html ? c.html(row[c.key], row) : esc(c.fmt ? c.fmt(row[c.key], row) : (row[c.key] ?? ""))}</td>`).join("")}</tr>`).join("")
    }</tbody></table>${r.length ? "" : `<p class="empty">No rows match.</p>`}`;
    el.dataset.count = r.length;
    el.dispatchEvent(new CustomEvent("rendered", { detail: r.length }));
  };
  el.addEventListener("click", e => {
    const k = e.target.closest("button[data-k]")?.dataset.k;
    if (!k) return;
    dir = k === sortKey ? -dir : 1; sortKey = k; render();
  });
  search?.addEventListener("input", render);
  render();
  return { render };
}

// Headline figure. An unknown reads "Unknown", never a zero or a dash. lead marks the one figure that gets the accent.
export function kpi(el, label, value, note = "", { lead = false } = {}) {
  const v = value === "" ? `<span class="kpi-value unknown">Unknown</span>` : `<span class="kpi-value">${esc(value)}</span>`;
  el.insertAdjacentHTML("beforeend",
    `<div class="kpi${lead ? " lead" : ""}"><span class="kpi-label">${esc(label)}</span>${v}${note ? `<span class="kpi-note">${esc(note)}</span>` : ""}</div>`);
}

// Feed labels arrive upper case ("ON TRACK"); the page shows them in sentence case.
export const cap = s => s ? s[0] + s.slice(1).toLowerCase() : "";

// Ranked list with thin bars: the small, different-in-kind companion to a page's main chart.
// items: [{label, value, text?, dot?}]; dot is a CSS colour.
export function rank(el, items) {
  const max = Math.max(...items.map(i => i.value), 1);
  el.innerHTML = items.map(i => `<li><span class="lbl">${i.dot ? `<span class="dot" style="background:${i.dot}"></span>` : ""}${esc(i.label)}</span>` +
    `<span class="v">${esc(i.text ?? num(i.value))}</span><span class="b" style="width:${(i.value / max * 100).toFixed(1)}%"></span></li>`).join("");
}

export function themeToggle(button) {
  const root = document.documentElement;
  const set = t => { root.dataset.theme = t; button.setAttribute("aria-pressed", t === "light"); button.textContent = t === "light" ? "Dark" : "Light"; };
  set(localStorage.getItem("theme") || "dark");
  button.addEventListener("click", () => {
    const t = root.dataset.theme === "light" ? "dark" : "light";
    localStorage.setItem("theme", t); set(t);
    document.dispatchEvent(new Event("themechange"));
  });
}

export const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Chart.js defaults from the current theme; call again on "themechange".
export function chartTheme() {
  const C = globalThis.Chart;
  if (!C) return;
  C.defaults.color = css("--faint");
  C.defaults.borderColor = css("--line");
  C.defaults.font.family = css("--mono");
  C.defaults.font.size = 11;
  C.defaults.plugins.legend.display = false;
  C.defaults.plugins.legend.labels.boxWidth = 8;
  C.defaults.plugins.legend.labels.boxHeight = 8;
  C.defaults.plugins.legend.labels.color = css("--muted");
  C.defaults.plugins.tooltip.backgroundColor = css("--raise");
  C.defaults.plugins.tooltip.titleColor = css("--ink");
  C.defaults.plugins.tooltip.bodyColor = css("--muted");
  C.defaults.plugins.tooltip.borderColor = css("--axis");
  C.defaults.plugins.tooltip.borderWidth = 1;
  C.defaults.plugins.tooltip.cornerRadius = 6;
  C.defaults.plugins.tooltip.padding = 10;
  C.defaults.elements.bar.borderRadius = 2;
  C.defaults.scale.border = { display: false };
  C.defaults.animation = matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 300 };
}
