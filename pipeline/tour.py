"""Artist tour box office: per-show sales, sell-through and how fast the tour is selling."""
import pandas as pd

from pipeline.common import load, local_day, rows, shift, shift_days, write_json
from pipeline.pit import _items, comps_split

TOURS = {"Wade Calloway": "Back Roads Revival"}


def build(artist: str = "Wade Calloway", today: pd.Timestamp | None = None) -> dict:
    days = shift_days()
    today = (today or pd.Timestamp.now(tz="UTC")).normalize()
    cur = shift(load("rc_current"), ["performance_date"], days)
    cur = cur[cur.artist_names.str.contains(artist, regex=False, na=False)
              & ~cur.cancelled.fillna(False).astype(bool)].copy()
    cur = cur.join(comps_split(cur.total_count, cur.total_comps, cur.breakdown_json.map(_items)))
    cur["date"] = local_day(cur.performance_date, cur.timezone_id)
    cur["sell_through"] = (cur.tix_distributed / cur.capacity * 100).round(1)
    # Average paid ticket needs a known paid count; with comps unresolved it stays blank.
    cur["avg_price"] = (cur.total_gross / cur.tix_sold.where(cur.tix_sold > 0)).round(2)
    cur["status"] = (cur.date < today.tz_localize(None)).map({True: "Played", False: "Upcoming"})

    # Tour pacing: each show's ticket odometer, carried forward day by day and summed.
    # A count that dips (a feed re-read) holds its high-water mark instead of un-selling tickets.
    h = shift(load("pit_history"), ["pulled_at"], days)
    h = h[h.event_id.isin(cur.event_id)].assign(day=lambda x: x.pulled_at.dt.tz_localize(None).dt.normalize())
    grid = (h.sort_values("pulled_at").groupby(["day", "event_id"]).total_count.last()
            .unstack().ffill().cummax().sum(axis=1))
    pacing = pd.DataFrame({"day": grid.index.date, "tickets": grid.values})

    known = cur.tix_sold.notna()
    return {
        "artist": artist,
        "tour": TOURS.get(artist),
        "as_of": today.date(),
        "kpis": {
            "shows": len(cur),
            "played": int((cur.status == "Played").sum()),
            "gross": cur.total_gross.sum(),
            "tickets_out": cur.tix_distributed.sum(),
            "sell_through": round(cur.tix_distributed.sum() / cur.capacity.sum() * 100, 1),
            "avg_price": round(cur.total_gross[known].sum() / cur.tix_sold[known].sum(), 2) if known.any() else None,
        },
        "shows": rows(cur.sort_values("date").assign(date=lambda x: x.date.dt.date, city=cur.address)[
            ["event_id", "date", "status", "venue_name", "city", "capacity", "tix_distributed", "tix_sold",
             "sell_through", "total_gross", "avg_price"]].rename(columns={
                 "tix_distributed": "distributed", "tix_sold": "sold", "total_gross": "gross"})),
        "pacing": rows(pacing),
    }


if __name__ == "__main__":
    print(write_json("tour", build()))
