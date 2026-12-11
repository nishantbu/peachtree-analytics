import { loadData, table, kpi, rank, money, num, pct, date, compact, themeToggle, chartTheme, css } from "../assets/ui.js";

themeToggle(document.getElementById("theme"));
try {
  const d = await loadData(), k = d.kpis;
  document.querySelector("h1").textContent = `${d.festival}: post-event report`;
  const K = document.getElementById("kpis");
  kpi(K, "Admission passes", num(k.admission_tickets), "net of refunds");
  kpi(K, "Admission gross", money(k.admission_gross), `${money(k.ticket_gross)} with parking and camping`);
  kpi(K, "Gate scans", num(k.gate_scans), `${num(k.scan_issues)} rejected at the gate`);
  kpi(K, "F&B gross", money(k.fnb_gross), `${num(k.fnb_items)} items sold`);
  kpi(K, "Declined F&B", pct(k.fnb_declined_pct), "of card attempts");

  table(document.getElementById("top"), d.fnb_top_items, [
    { key: "item", label: "Top items" }, { key: "items", label: "Sold", num: true, fmt: num },
    { key: "revenue", label: "Revenue", num: true, fmt: money }]);
  table(document.getElementById("aud"), d.audience, [
    { key: "artist", label: "Act" }, { key: "listeners", label: "Listeners", num: true, fmt: compact },
    { key: "top_age", label: "Largest age band" }, { key: "female_pct", label: "Female", num: true, fmt: pct },
    ...["13-17", "18-24", "25-34", "35-44", "45-64", "65+"].map(a => ({ key: a, label: a, num: true, fmt: compact }))]);

  // Top six pass types by volume; the rest roll into one row so the list stays beside its chart.
  const mix = [...d.ticket_mix].sort((x, y) => y.qty - x.qty), rest = mix.slice(6);
  rank(document.getElementById("mix"), [...mix.slice(0, 6).map(t => ({ label: t.ticket, value: t.qty })),
    ...(rest.length ? [{ label: `${rest.length} other pass types`, value: rest.reduce((a, t) => a + t.qty, 0) }] : [])]);
  rank(document.getElementById("cats"), d.fnb_categories.map(c => ({ label: c.category, value: c.revenue, text: money(c.revenue) })));

  const days = [...new Set(d.scans_by_hour.map(r => r.day))];
  const hours = [...new Set(d.scans_by_hour.map(r => r.hour))].sort((a, b) => a - b);
  const hh = h => `${(h % 12) || 12}${h < 12 ? "am" : "pm"}`;
  const total = h => d.scans_by_hour.filter(r => r.hour === h).reduce((a, r) => a + r.scans, 0);
  const peak = hours.reduce((a, h) => total(h) > total(a) ? h : a, hours[0]);
  const charts = () => {
    if (!globalThis.Chart) return;
    const bar = (id, labels, datasets, options) => new Chart(document.getElementById(id),
      { type: "bar", data: { labels, datasets }, options: { maintainAspectRatio: false, ...options } });
    // Days are neutral steps; the weekend's busiest hour is the one amber column.
    const dayTone = ["--bar", "--muted", "--bar-2"];
    const make = () => { chartTheme(); return [
      bar("weekly", d.sales_by_week.map(w => date(w.week_start).replace(/, \d{4}$/, "")),
        [{ data: d.sales_by_week.map(w => w.gross), backgroundColor: css("--bar"), maxBarThickness: 24 }],
        { scales: { y: { ticks: { callback: v => "$" + compact(v), maxTicksLimit: 5 } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } } },
          plugins: { tooltip: { callbacks: { label: c => money(c.raw) } } } }),
      bar("scans", hours.map(hh), days.map((day, i) => ({ label: day,
        data: hours.map(h => d.scans_by_hour.find(r => r.day === day && r.hour === h)?.scans ?? 0),
        backgroundColor: hours.map(h => css(h === peak ? "--accent" : dayTone[i % dayTone.length])) })),
        { scales: { x: { grid: { display: false } } },
          plugins: { legend: { display: true, align: "start", labels: { generateLabels: c => c.data.datasets.map((ds, i) =>
            ({ text: ds.label, fillStyle: css(dayTone[i % dayTone.length]), strokeStyle: "transparent", fontColor: css("--muted"), datasetIndex: i })) } } } }),
    ]; };
    let live = make();
    document.addEventListener("themechange", () => { live.forEach(c => c.destroy()); live = make(); });
  };
  document.readyState === "complete" ? charts() : addEventListener("load", charts);
} catch (err) {
  document.querySelector("main").insertAdjacentHTML("beforeend", `<p class="err">Could not load the data: ${err.message}</p>`);
}
