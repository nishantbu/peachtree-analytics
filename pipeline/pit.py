"""Peachtree Intelligence: show health, break-even, weekly revenue and settlement.

Rules follow the production tool. Two of them matter most:
an unknown stays unknown (no break-even or no gross is never "BELOW by $X"),
and weekly revenue counts every show ever tracked, not only today's roster.
"""
import json

import numpy as np
import pandas as pd

from pipeline.common import load, local_day, rows, shift, shift_days, write_json

HEALTH_ORDER = ["STALLED", "SHORT", "CLOSE", "ON TRACK", "CLEARED", "SOLD OUT", "COMPLETED",
                "ON SALE", "NOT ON SALE", "NO DATA"]
COV_CLOSE = 0.5   # pace covers half the gap: a targeted promo closes it
COV_SHORT = 0.1   # covers a tenth: behind, but still moving


def comps_split(count: pd.Series, comps: pd.Series, items: pd.Series) -> pd.DataFrame:
    """Are comps inside the reported count or on top of it? The tier breakdown decides.

    INSIDE  - tiers sum to the count, so comps are part of it: sold = count - comps.
    OUTSIDE - tiers exceed the count by exactly the comps: sold = count.
    UNKNOWN - neither adds up: sold stays blank rather than guessed.
    """
    count, comps, items = (pd.to_numeric(s, errors="coerce") for s in (count, comps, items))
    known = comps.notna() & items.notna()
    inside = known & (items == count)
    outside = known & ~inside & (items - count == comps)
    basis = np.select([inside, outside], ["INSIDE", "OUTSIDE"], "UNKNOWN")
    sold = np.select([inside, outside], [count - comps, count], np.nan)
    dist = np.where(outside, count + comps, count)
    return pd.DataFrame({"tix_distributed": dist, "tix_sold": sold, "comps_basis": basis}, index=count.index)


def be_status(gross: pd.Series, breakeven: pd.Series) -> pd.Series:
    return pd.Series(np.select(
        [breakeven.isna(), gross.isna(), gross >= breakeven],
        ["NO DEAL", "NO GROSS", "ABOVE"], "BELOW"), index=gross.index)


def show_health(d: pd.DataFrame) -> pd.Series:
    days, cov, be, pct = d.days_to_show, d.coverage, d.be_status, d.pct_sold
    pre = d["pre_onsale"] if "pre_onsale" in d else pd.Series(False, index=d.index)
    return pd.Series(np.select([
        days < 0,
        d.sold_out.fillna(False).astype(bool),
        pre.fillna(False).astype(bool) & (pct.fillna(0) <= 0),
        be == "ABOVE",
        pct.isna(),
        cov.isna() & (be == "NO GROSS"),
        cov.isna(),
        cov >= 1,
        cov >= COV_CLOSE,
        cov >= COV_SHORT,
    ], ["COMPLETED", "SOLD OUT", "NOT ON SALE", "CLEARED", "NO DATA", "NO DATA", "ON SALE",
        "ON TRACK", "CLOSE", "SHORT"], "STALLED"), index=d.index)


def weekly_revenue(history: pd.DataFrame, today: pd.Timestamp | None = None) -> pd.DataFrame:
    """Gross added per Monday-start week, summed over every event in history.

    A falling odometer (a platform re-read) is clamped to zero, never a negative week.
    The week still in progress is left out: three days of sales would read as a drop.
    """
    h = history.sort_values(["event_id", "pulled_at"])
    added = h.groupby("event_id").total_gross.diff().clip(lower=0)
    week = (h.pulled_at.dt.tz_localize(None).dt.normalize()
            - pd.to_timedelta(h.pulled_at.dt.weekday, unit="D"))
    w = (pd.DataFrame({"week_start": week, "gross": added}).dropna()
         .groupby("week_start", as_index=False).gross.sum())
    if today is not None:
        w = w[w.week_start + pd.Timedelta(days=7) <= today.tz_localize(None)]
    return w


def settle_state(d: pd.DataFrame) -> pd.Series:
    past = d.days_to_show < 0
    s = d.prism_status
    return pd.Series(np.select(
        [~past, s.isna(), s >= 4, s >= 3],
        [None, "NO PRISM", "SETTLED", "IN SETTLEMENT"], "AWAITING"), index=d.index).replace({"None": None})


def _items(js) -> float:
    """Sum of tier counts in a breakdown (one or two levels deep); NaN when unreadable."""
    try:
        p = json.loads(js)
    except (TypeError, ValueError):
        return np.nan
    if not isinstance(p, dict) or not p:
        return np.nan
    first = next(iter(p.values()))
    levels = [p] if isinstance(first, dict) and {"count", "gross"} & first.keys() else p.values()
    return float(sum(v.get("count") or 0 for lv in levels for k, v in lv.items()
                     if k != "Total" and isinstance(v, dict)))


def _momentum(history: pd.DataFrame, today: pd.Timestamp) -> pd.Series:
    """Gross added over the last seven days, per event."""
    h = history.sort_values("pulled_at")
    now = h.groupby("event_id").total_gross.last()
    then = h[h.pulled_at <= today - pd.Timedelta(days=7)].groupby("event_id").total_gross.last()
    return (now - then).clip(lower=0)


def build(today: pd.Timestamp | None = None) -> dict:
    days = shift_days()
    today = (today or pd.Timestamp.now(tz="UTC")).normalize()
    cur = shift(load("rc_current"), ["performance_date", "onsale_date", "pulled_at"], days)
    cur = cur[~cur.cancelled.fillna(False).astype(bool) & ~cur.is_archived.fillna(False).astype(bool)].copy()
    hist = shift(load("pit_history"), ["pulled_at", "performance_date"], days)
    prism = shift(load("pit_prism"), ["performance_date"], days)
    mkt = shift(load("pit_marketers"), ["mkt_date"], days)

    cur["artist"] = cur.artist_names.str.split(",").str[0].str.strip()
    cur["show_day"] = local_day(cur.performance_date, cur.timezone_id)
    cur["days_to_show"] = (cur.show_day - today.tz_localize(None)).dt.days
    cur = cur.join(comps_split(cur.total_count, cur.total_comps, cur.breakdown_json.map(_items)))
    cur["pct_sold"] = (cur.tix_distributed / cur.capacity * 100).round(1)

    # Prism deal per show: same lead act and venue, show dates within a day (time zones).
    prism["show_day"] = prism.performance_date.dt.tz_localize(None).dt.normalize()
    m = cur[["event_id", "artist", "venue_name", "show_day"]].merge(
        prism, left_on=["artist", "venue_name"], right_on=["name", "venue_name"], suffixes=("", "_p"))
    m = m[(m.show_day - m.show_day_p).abs() <= pd.Timedelta(days=1)].drop_duplicates("event_id")
    # Prism break-even is net of taxes and fees; RealCount reports gross. Put both on gross.
    m["be_gross"] = m.breakeven_amount / m.net_gross_ratio.where(m.net_gross_ratio > 0, 1)
    cur = cur.merge(m[["event_id", "be_gross", "status", "talent_buyer", "act_gross", "act_net_profit",
                       "est_net_profit"]].rename(columns={"status": "prism_status"}), on="event_id", how="left")

    cur["be_status"] = be_status(cur.total_gross, cur.be_gross)
    cur["be_gap"] = cur.total_gross - cur.be_gross
    gap = cur.be_gross - cur.total_gross
    rate = cur.event_id.map(_momentum(hist, today))
    cur["coverage"] = np.where((gap > 0) & (cur.days_to_show >= 0) & rate.notna(),
                               rate * (cur.days_to_show / 7) / gap, np.nan)
    cur["pre_onsale"] = cur.onsale_date > today
    cur["health"] = show_health(cur)
    cur["settle"] = settle_state(cur)

    mkt["mkt_day"] = mkt.mkt_date.dt.tz_localize(None).dt.normalize()
    mm = cur[["event_id", "artist", "show_day"]].merge(mkt, on="artist")
    mm = mm[(mm.show_day - mm.mkt_day).abs() <= pd.Timedelta(days=1)].drop_duplicates("event_id")
    cur = cur.merge(mm[["event_id", "marketer"]], on="event_id", how="left")

    up, past = cur[cur.days_to_show >= 0], cur[cur.days_to_show < 0]
    this_year = past[past.show_day.dt.year == today.year]
    events = cur.assign(date=cur.show_day.dt.date, city=cur.address).rename(columns={
        "total_gross": "gross", "tix_sold": "sold", "tix_distributed": "distributed", "be_status": "breakeven"})
    cols = ["event_id", "artist", "artist_names", "venue_name", "city", "date", "days_to_show", "health",
            "breakeven", "be_gap", "sold", "distributed", "capacity", "pct_sold", "gross", "marketer",
            "talent_buyer", "settle"]
    st = cur[cur.settle.notna()].assign(date=lambda x: x.show_day.dt.date,
                                         settle_gap=lambda x: x.act_gross - x.total_gross)
    return {
        "as_of": today.date(),
        "health_order": HEALTH_ORDER,
        "kpis": {
            "upcoming_shows": len(up),
            "upcoming_tickets": up.tix_distributed.sum(),
            "upcoming_gross": up.total_gross.sum(),
            "year_gross_completed": this_year.total_gross.sum(),
            "shows_this_week": int((up.days_to_show < 7).sum()),
            "behind_pace": int(up.health.isin(["STALLED", "SHORT", "CLOSE"]).sum()),
            "no_deal": int((up.be_status == "NO DEAL").sum()),
        },
        # Upcoming soonest first, then completed shows most recent first.
        "events": rows(events.assign(_k=events.days_to_show.where(events.days_to_show >= 0, 10_000 - events.days_to_show))
                       .sort_values("_k")[cols]),
        "weekly": rows(weekly_revenue(hist, today).tail(26)),
        "settlement": {
            "counts": st.settle.value_counts().to_dict(),
            "rows": rows(st[["artist", "venue_name", "date", "settle", "total_gross", "act_gross",
                             "settle_gap", "act_net_profit"]].sort_values("date", ascending=False)),
        },
    }


if __name__ == "__main__":
    print(write_json("pit", build()))
