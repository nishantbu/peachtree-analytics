import pandas as pd

from pipeline import tour
from pipeline.common import load


def test_only_this_artist():
    b = tour.build()
    ids = set(load("rc_current").query("artist_names.str.contains('Wade Calloway')", engine="python").event_id)
    assert b["shows"] and {s["event_id"] for s in b["shows"]} <= ids
    assert b["kpis"]["shows"] == len(b["shows"])


def test_pacing_is_cumulative():
    p = pd.DataFrame(tour.build()["pacing"])
    assert p.tickets.is_monotonic_increasing or len(p) < 2


def test_avg_ticket_blank_when_sold_unknown():
    s = pd.DataFrame(tour.build()["shows"])
    assert s.loc[s.sold.isna(), "avg_price"].isna().all()
