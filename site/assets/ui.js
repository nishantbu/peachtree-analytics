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

export function kpi(el, label, value, note = "") {
  el.insertAdjacentHTML("beforeend",
    `<div class="kpi"><span class="kpi-label">${esc(label)}</span><span class="kpi-value">${esc(value === "" ? "—" : value)}</span>${note ? `<span class="kpi-note">${esc(note)}</span>` : ""}</div>`);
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
  C.defaults.color = css("--muted");
  C.defaults.borderColor = css("--line");
  C.defaults.font.family = css("--mono");
  C.defaults.font.size = 11;
  C.defaults.plugins.legend.display = false;
  C.defaults.animation = matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 300 };
}
