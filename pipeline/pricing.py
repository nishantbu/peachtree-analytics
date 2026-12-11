"""Pricing and demand: year-over-year results, the latest year's price tiers, and how fast each year sold."""
from pipeline.common import load, rows, write_json

EVENT = "Live at the Station"
MIN_TIER_QTY = 50  # tiers smaller than this are one-off comps or upgrades, not a price anyone chose


def build() -> dict:
    kpi = load("lats_kpi")
    tiers = load("lats_tier_summary")
    latest = int(tiers.event_year.max())
    t = tiers[(tiers.event_year == latest) & (tiers.qty_sold >= MIN_TIER_QTY)]
    t = t.rename(columns={"event_year": "year", "ticket_type_clean": "type", "TicketPrice": "price", "qty_sold": "qty"})
    by_type = tiers.groupby(["event_year", "ticket_type_clean"]).agg(qty=("qty_sold", "sum"), revenue=("revenue", "sum")).reset_index()
    curve = load("lats_demand_curve")[["event_year", "pct_position", "pct_cum", "days_to_event"]]
    return {
        "event": EVENT,
        "latest_year": latest,
        "kpi": rows(kpi[["event_year", "total_tickets", "total_revenue", "avg_ticket_price", "avg_ga_price", "avg_vip_price",
                         "ga_tickets", "vip_tickets", "days_on_sale"]]),
        "tiers": rows(t[["year", "type", "price", "qty", "revenue"]].sort_values(["type", "price"])),
        "by_type": rows(by_type.rename(columns={"event_year": "year", "ticket_type_clean": "type"})),
        "demand_curve": rows(curve),
    }


if __name__ == "__main__":
    print(write_json("pricing", build()))
