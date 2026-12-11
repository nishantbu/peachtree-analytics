import { loadData, table, kpi, money, num, pct, date, compact, themeToggle, chartTheme, css } from "../assets/ui.js";

themeToggle(document.getElementById("theme"));
try {
  const d = await loadData(), k = d.kpis;
  document.getElementById("title").textContent = `${d.artist}: ${d.tour} tour`;
  document.getElementById("asof").textContent = `As of ${date(d.as_of)}, ${k.shows} dates`;
  const K = document.getElementById("kpis");
  kpi(K, "Tour gross", money(k.gross), "all dates");
  kpi(K, "Tickets out", num(k.tickets_out), `${k.played} of ${k.shows} dates played`);
  kpi(K, "Sell-through", pct(k.sell_through), "tickets out / capacity");
  kpi(K, "Average paid ticket", k.avg_price === null ? "" : "$" + k.avg_price.toFixed(2));
  table(document.getElementById("shows"), d.shows, [
    { key: "date", label: "Date", fmt: date }, { key: "status", label: "Status" },
    { key: "venue_name", label: "Venue" }, { key: "city", label: "City" },
    { key: "capacity", label: "Capacity", num: true, fmt: num },
    { key: "distributed", label: "Tickets out", num: true, fmt: num },
    { key: "sold", label: "Paid", num: true, fmt: num },
    { key: "sell_through", label: "Sell-through", num: true, fmt: pct },
    { key: "gross", label: "Gross", num: true, fmt: money },
    { key: "avg_price", label: "Avg ticket", num: true, fmt: v => v === null ? "" : "$" + v.toFixed(2) },
  ], { search: document.getElementById("q") });

  const charts = () => {
    if (!globalThis.Chart) return;
    const make = () => { chartTheme(); return new Chart(document.getElementById("pace"), {
      type: "line",
      data: { labels: d.pacing.map(p => date(p.day)), datasets: [{ data: d.pacing.map(p => p.tickets),
        borderColor: css("--accent"), backgroundColor: css("--accent"), pointRadius: 0, pointHoverRadius: 4, borderWidth: 2, tension: .25 }] },
      options: { maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        scales: { x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } }, y: { ticks: { callback: v => compact(v) } } },
        plugins: { tooltip: { callbacks: { label: c => `${num(c.raw)} tickets` } } } } }); };
    let live = make();
    document.addEventListener("themechange", () => { live.destroy(); live = make(); });
  };
  document.readyState === "complete" ? charts() : addEventListener("load", charts);
} catch (err) {
  document.querySelector("main").insertAdjacentHTML("beforeend", `<p class="err">Could not load the data: ${err.message}</p>`);
}
