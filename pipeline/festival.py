"""Festival post-event report: ticket sales, gate scans, food and beverage, and the lineup's audience."""
import pandas as pd

from pipeline.common import load, rows, write_json

FESTIVAL = "Rock the Country, Bellville TX"
AGES = ["13-17", "18-24", "25-34", "35-44", "45-64", "65+"]


def money(s: pd.Series) -> pd.Series:
    return pd.to_numeric(s.astype("string").str.replace(r"[$,\s]", "", regex=True), errors="coerce")


def signed(fg: pd.DataFrame) -> pd.DataFrame:
    """Charges count, refunds subtract, voids never happened."""
    sign = fg["Action Type"].map({"Charge": 1, "Refund": -1}).fillna(0)
    return pd.DataFrame({"qty": fg.Quantity * sign, "gross": money(fg["Base Gross Price"]) * sign}, index=fg.index)


def _audience() -> list[dict]:
    """The audience sheet stacks Male, Female and TOTAL blocks; keep artists, ages and the female share."""
    a = load("rtc_audience")
    first = a.columns[0]
    block = a[first].where(a[first].isin(["Female", "TOTAL"])).ffill().fillna("Male")
    a = a.rename(columns={first: "artist"})
    a = a[a.artist.notna() & ~a.artist.isin(["Female", "TOTAL", "Male"]) & a[AGES[0]].notna()]
    for c in AGES:
        a[c] = pd.to_numeric(a[c], errors="coerce")
    a = a.assign(block=block[a.index])
    tot = a[a.block == "TOTAL"].set_index("artist")[AGES]
    fem = a[a.block == "Female"].set_index("artist")[AGES].sum(axis=1)
    out = tot.assign(listeners=tot.sum(axis=1))
    out["female_pct"] = (fem / out.listeners * 100).round(1)
    out["top_age"] = tot.idxmax(axis=1)
    return rows(out.reset_index().sort_values("listeners", ascending=False))


def build() -> dict:
    fg = load("rtc_frontgate")
    fg = fg.join(signed(fg))
    fg["when"] = pd.to_datetime(fg["Order Action Date"], format="%m/%d/%Y %I:%M%p", errors="coerce")
    adm = fg[fg["Event Title"].str.contains("Passes", na=False)]

    week = (adm.when.dt.normalize() - pd.to_timedelta(adm.when.dt.weekday, unit="D"))
    by_week = adm.groupby(week).agg(tickets=("qty", "sum"), gross=("gross", "sum")).reset_index(names="week_start")
    mix = adm.groupby("Ticket Name").qty.sum().sort_values(ascending=False).head(12)

    sc = load("rtc_scans")
    sc = sc[sc.Status == "Good scan"].assign(t=lambda x: pd.to_datetime(x.Scanned, format="%m/%d/%Y %H:%M", errors="coerce"))
    hours = (sc.assign(day=sc.t.dt.strftime("%a %b %d"), hour=sc.t.dt.hour)
             .groupby(["day", "hour"]).Qty.sum().reset_index(name="scans"))

    fb = load("rtc_fnb_items")
    fb = fb[fb["Payment Status"] == "approved"].assign(price=lambda x: money(x["Item Price"]))
    cat = fb.groupby("Item Category").price.agg(["sum", "count"]).sort_values("sum", ascending=False)
    top = fb.groupby("Item Name").price.agg(["sum", "count"]).sort_values("sum", ascending=False).head(10)

    return {
        "festival": FESTIVAL,
        "kpis": {
            "admission_tickets": adm.qty.sum(),
            "ticket_gross": fg.gross.sum(),
            "admission_gross": adm.gross.sum(),
            "gate_scans": sc.Qty.sum(),
            "scan_issues": int((load("rtc_scans").Status != "Good scan").sum()),
            "fnb_gross": fb.price.sum(),
            "fnb_items": len(fb),
            "fnb_declined_pct": round((1 - len(fb) / len(load("rtc_fnb_items"))) * 100, 1),
        },
        "sales_by_week": rows(by_week.assign(week_start=by_week.week_start.dt.date)),
        "ticket_mix": [{"ticket": k, "qty": v} for k, v in mix.items()],
        "scans_by_hour": rows(hours),
        "fnb_categories": [{"category": k, "revenue": r["sum"], "items": r["count"]} for k, r in cat.iterrows()],
        "fnb_top_items": [{"item": k, "revenue": r["sum"], "items": r["count"]} for k, r in top.iterrows()],
        "audience": _audience(),
    }


if __name__ == "__main__":
    print(write_json("festival-report", build()))
