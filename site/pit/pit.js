import { loadData, table, kpi, money, num, pct, date, compact, themeToggle, chartTheme, css } from "../assets/ui.js";

const TONE = { STALLED: "--bad", SHORT: "--bad", CLOSE: "--warn", "ON TRACK": "--good", CLEARED: "--good",
  "SOLD OUT": "--good", COMPLETED: "--neutral", "ON SALE": "--neutral", "NOT ON SALE": "--neutral", "NO DATA": "--neutral" };
const BE_TONE = { ABOVE: "--good", BELOW: "--bad" };
const status = (v, tone) => v ? `<span class="status"><span class="dot" style="background:var(${tone[v] || "--neutral"})"></span>${v}</span>` : "";
const signed = v => v === null || v === undefined ? "" : `<span class="${v < 0 ? "neg" : "pos"}">${money(v)}</span>`;

themeToggle(document.getElementById("theme"));

try {
  const d = await loadData();
  const k = d.kpis, up = d.events.filter(e => e.days_to_show >= 0);
  document.getElementById("asof").textContent = `As of ${date(d.as_of)} · ${d.events.length} shows tracked`;
  const K = document.getElementById("kpis");
  kpi(K, "Upcoming shows", num(k.upcoming_shows), `${num(k.shows_this_week)} this week`);
  kpi(K, "Tickets out", compact(k.upcoming_tickets), "upcoming shows");
  kpi(K, "Upcoming gross", "$" + compact(k.upcoming_gross));
  kpi(K, "Behind pace", num(k.behind_pace), "stalled, short or close");
  kpi(K, "No deal on file", num(k.no_deal), "break-even unknown");

  // Health chips filter the table; counts cover every show listed, played or upcoming.
  const counts = Object.fromEntries(d.health_order.map(h => [h, d.events.filter(e => e.health === h).length]));
  const active = new Set();
  const chips = document.getElementById("chips");
  chips.innerHTML = d.health_order.filter(h => counts[h]).map(h =>
    `<button class="chip" type="button" aria-pressed="false" data-h="${h}"><span class="dot" style="background:var(${TONE[h]})"></span>${h}<span class="k">${counts[h]}</span></button>`).join("");
  const shows = table(document.getElementById("shows"), d.events, [
    { key: "artist", label: "Artist" },
    { key: "venue_name", label: "Venue" },
    { key: "city", label: "City" },
    { key: "date", label: "Date", fmt: date },
    { key: "days_to_show", label: "Days", num: true, fmt: num },
    { key: "health", label: "Health", html: v => status(v, TONE) },
    { key: "breakeven", label: "Break-even", html: v => status(v, BE_TONE) },
    { key: "be_gap", label: "vs break-even", num: true, html: signed },
    { key: "distributed", label: "Tickets out", num: true, fmt: num },
    { key: "sold", label: "Sold", num: true, fmt: num },
    { key: "pct_sold", label: "% cap", num: true, fmt: pct },
    { key: "gross", label: "Gross", num: true, fmt: money },
    { key: "marketer", label: "Marketer" },
    { key: "talent_buyer", label: "Talent buyer" },
  ], { search: document.getElementById("q"), filter: e => !active.size || active.has(e.health) });
  const count = document.getElementById("count");
  document.getElementById("shows").addEventListener("rendered", e => count.textContent = `${e.detail} show${e.detail === 1 ? "" : "s"}`);
  shows.render();
  chips.addEventListener("click", e => {
    const b = e.target.closest("button[data-h]"); if (!b) return;
    const h = b.dataset.h; active.has(h) ? active.delete(h) : active.add(h);
    b.setAttribute("aria-pressed", active.has(h)); shows.render();
  });

  const st = d.settlement, S = document.getElementById("st-kpis");
  for (const s of ["SETTLED", "IN SETTLEMENT", "AWAITING", "NO PRISM"])
    kpi(S, s === "NO PRISM" ? "No deal match" : s[0] + s.slice(1).toLowerCase(), num(st.counts[s] ?? 0));
  table(document.getElementById("settle"), st.rows, [
    { key: "artist", label: "Artist" }, { key: "venue_name", label: "Venue" }, { key: "date", label: "Date", fmt: date },
    { key: "settle", label: "State" },
    { key: "total_gross", label: "Feed gross", num: true, fmt: money },
    { key: "act_gross", label: "Settled gross", num: true, fmt: money },
    { key: "settle_gap", label: "Gap", num: true, html: signed },
    { key: "act_net_profit", label: "Net profit", num: true, html: signed },
  ]);

  // Charts wait for Chart.js (deferred); the tables above never depend on it.
  const charts = () => {
    if (!globalThis.Chart) return;
    const make = () => {
      chartTheme();
      const weekly = new Chart(document.getElementById("weekly"), {
        type: "bar",
        data: { labels: d.weekly.map(w => date(w.week_start.slice(0, 10)).replace(/, \d{4}$/, "")),
          datasets: [{ data: d.weekly.map(w => w.gross), backgroundColor: css("--accent") }] },
        options: { maintainAspectRatio: false, scales: { y: { ticks: { callback: v => "$" + compact(v) } }, x: { grid: { display: false } } },
          plugins: { title: { display: true, text: "Gross added per week", align: "start", color: css("--ink") },
            tooltip: { callbacks: { label: c => money(c.raw) } } } },
      });
      const hs = d.health_order.filter(h => up.some(e => e.health === h));
      const health = new Chart(document.getElementById("health"), {
        type: "bar",
        data: { labels: hs, datasets: [{ data: hs.map(h => up.filter(e => e.health === h).length), backgroundColor: hs.map(h => css(TONE[h])) }] },
        options: { indexAxis: "y", maintainAspectRatio: false, scales: { x: { ticks: { precision: 0 } }, y: { grid: { display: false } } },
          plugins: { title: { display: true, text: "Upcoming shows by health", align: "start", color: css("--ink") } } },
      });
      return [weekly, health];
    };
    let live = make();
    document.addEventListener("themechange", () => { live.forEach(c => c.destroy()); live = make(); });
  };
  document.readyState === "complete" ? charts() : addEventListener("load", charts);
} catch (err) {
  document.querySelector("main").insertAdjacentHTML("beforeend", `<p class="err">Could not load the data: ${err.message}</p>`);
}
