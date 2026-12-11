import { loadData, kpi, money, num, pct, compact, themeToggle, chartTheme, css } from "../assets/ui.js";
import { scenario } from "./model.js";

themeToggle(document.getElementById("theme"));
try {
  const d = await loadData();
  const [prev, cur] = d.kpi.slice(-2);
  const chg = (a, b) => `${b >= a ? "+" : ""}${((b / a - 1) * 100).toFixed(1)}% vs ${prev.event_year}`;
  document.getElementById("asof").textContent = `${cur.event_year} on-sale against ${prev.event_year}`;
  document.querySelector("h1").textContent = `${d.event}: pricing and demand`;
  const K = document.getElementById("kpis");
  kpi(K, `${cur.event_year} tickets`, num(cur.total_tickets), chg(prev.total_tickets, cur.total_tickets));
  kpi(K, `${cur.event_year} revenue`, money(cur.total_revenue), chg(prev.total_revenue, cur.total_revenue));
  kpi(K, "Average ticket", money(cur.avg_ticket_price), chg(prev.avg_ticket_price, cur.avg_ticket_price));
  kpi(K, "Days on sale", num(cur.days_on_sale), `${num(prev.days_on_sale)} in ${prev.event_year}`);

  // What-if: one slider per price tier, -30% to +30% around today's price.
  const tiers = d.tiers, prices = tiers.map(t => t.price);
  const base = scenario(tiers, prices, 0).revenue;
  document.getElementById("whatif-sub").textContent =
    `${d.latest_year} price tiers with at least 50 tickets sold. Move a price and see revenue and volume respond.`;
  const box = document.getElementById("sliders");
  box.innerHTML = tiers.map((t, i) => `<div class="slider"><label for="p${i}">${t.type} at ${money(t.price)} <span class="k">${num(t.qty)} sold</span></label>` +
    `<input type="range" id="p${i}" min="${(t.price * .7).toFixed(2)}" max="${(t.price * 1.3).toFixed(2)}" step="any" value="${t.price}">` +
    `<output id="o${i}" for="p${i}">${money(t.price)}</output></div>`).join("");
  const el = document.getElementById("el"), res = document.getElementById("result");
  const update = () => {
    const e = Number(el.value);
    document.getElementById("el-o").textContent = e.toFixed(1);
    tiers.forEach((t, i) => { prices[i] = Number(document.getElementById(`p${i}`).value); document.getElementById(`o${i}`).textContent = money(prices[i]); });
    const s = scenario(tiers, prices, e), q0 = tiers.reduce((a, t) => a + t.qty, 0), q1 = s.qty.reduce((a, q) => a + q, 0);
    res.innerHTML = "";
    kpi(res, "Scenario revenue", money(s.revenue), `${s.revenue >= base ? "+" : ""}${money(s.revenue - base)} vs actual`, { lead: true });
    kpi(res, "Tickets", num(q1), `${q1 >= q0 ? "+" : ""}${num(q1 - q0)} vs actual`);
  };
  box.addEventListener("input", update); el.addEventListener("input", update);
  document.getElementById("reset").addEventListener("click", () => { tiers.forEach((t, i) => document.getElementById(`p${i}`).value = t.price); update(); });
  update();

  const years = [...new Set(d.by_type.map(r => r.year))], types = [...new Set(d.by_type.map(r => r.type))];
  const charts = () => {
    if (!globalThis.Chart) return;
    // Neutral steps for the years; the GR ticket, where the decline sits, is the amber column.
    const last = i => i === years.length - 1;
    const tone = (i, t) => css(t === "GR" ? (last(i) ? "--accent" : "--accent-soft") : (last(i) ? "--muted" : "--bar"));
    const make = () => { chartTheme(); return [
      new Chart(document.getElementById("types"), { type: "bar",
        data: { labels: types, datasets: years.map((y, i) => ({ label: String(y), maxBarThickness: 40,
          backgroundColor: types.map(t => tone(i, t)),
          data: types.map(t => d.by_type.find(r => r.year === y && r.type === t)?.qty ?? 0) })) },
        options: { maintainAspectRatio: false, scales: { x: { grid: { display: false } } },
          plugins: { legend: { display: true, align: "end", labels: { generateLabels: c => c.data.datasets.map((ds, i) =>
            ({ text: ds.label, fillStyle: css(last(i) ? "--muted" : "--bar"), strokeStyle: "transparent", fontColor: css("--muted"), datasetIndex: i })) } } } } }),
      new Chart(document.getElementById("curve"), { type: "line",
        data: { datasets: years.map((y, i) => ({ label: String(y), borderColor: css(last(i) ? "--ink" : "--bar"), backgroundColor: css(last(i) ? "--ink" : "--bar"),
          pointRadius: 0, borderWidth: last(i) ? 2 : 1.5,
          data: d.demand_curve.filter(r => r.event_year === y).map(r => ({ x: r.pct_position * 100, y: r.pct_cum })) })) },
        options: { maintainAspectRatio: false, parsing: false,
          scales: { x: { type: "linear", min: 0, max: 100, ticks: { callback: v => v + "%", maxTicksLimit: 6 }, title: { display: true, text: "On-sale window elapsed" } },
                    y: { min: 0, max: 100, ticks: { callback: v => v + "%", maxTicksLimit: 6 } } },
          plugins: { legend: { display: true, align: "end" },
            tooltip: { callbacks: { label: c => `${c.dataset.label}: ${pct(c.raw.y)} sold at ${pct(c.raw.x)} of window` } } } } }),
    ]; };
    let live = make();
    document.addEventListener("themechange", () => { live.forEach(c => c.destroy()); live = make(); });
  };
  document.readyState === "complete" ? charts() : addEventListener("load", charts);
} catch (err) {
  document.querySelector("main").insertAdjacentHTML("beforeend", `<p class="err">Could not load the data: ${err.message}</p>`);
}
