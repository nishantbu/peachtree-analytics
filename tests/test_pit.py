import pandas as pd

from pipeline import pit


def test_comps_inside_outside_unknown():
    r = pit.comps_split(pd.Series([100, 100, 100]), pd.Series([10, 10, None]), pd.Series([100, 110, 100]))
    assert list(r.comps_basis) == ["INSIDE", "OUTSIDE", "UNKNOWN"]
    assert list(r.tix_sold.fillna(-1)) == [90, 100, -1]
    assert list(r.tix_distributed) == [100, 110, 100]


def test_be_status_unknowns():
    s = pit.be_status(pd.Series([50.0, None, 50.0, 30.0]), pd.Series([None, 40.0, 40.0, 40.0]))
    assert list(s) == ["NO DEAL", "NO GROSS", "ABOVE", "BELOW"]


def test_weekly_includes_departed_shows():
    h = pd.DataFrame({"event_id": ["A", "A", "GONE", "GONE"],
                      "pulled_at": pd.to_datetime(["2026-07-06", "2026-07-13", "2026-07-06", "2026-07-13"], utc=True),
                      "total_gross": [0, 100, 0, 50]})
    w = pit.weekly_revenue(h)
    assert w.gross.sum() == 150


def test_weekly_ignores_odometer_resets():
    # A platform change that re-reads the whole odometer must not count as a sales week.
    h = pd.DataFrame({"event_id": ["A"] * 3,
                      "pulled_at": pd.to_datetime(["2026-07-06", "2026-07-13", "2026-07-20"], utc=True),
                      "total_gross": [100, 40, 60]})
    assert pit.weekly_revenue(h).gross.sum() == 20


def test_health_labels():
    today = pd.Timestamp("2026-07-01", tz="UTC")
    d = pd.DataFrame({
        "days_to_show": [-3, 10, 10, 10, 10, 10, 10],
        "sold_out": [False, True, False, False, False, False, False],
        "be_status": ["BELOW", "BELOW", "ABOVE", "BELOW", "BELOW", "BELOW", "NO DEAL"],
        "pct_sold": [50, 90, 60, 40, 40, 40, None],
        "coverage": [None, None, None, 1.2, 0.6, 0.05, None],
    })
    assert list(pit.show_health(d)) == ["COMPLETED", "SOLD OUT", "CLEARED", "ON TRACK", "CLOSE", "STALLED", "NO DATA"]


def test_settle_state():
    d = pd.DataFrame({"days_to_show": [-5, -5, -5, -5, 4], "prism_status": [4, 3, 2, None, 2]})
    assert list(pit.settle_state(d).fillna("-")) == ["SETTLED", "IN SETTLEMENT", "AWAITING", "NO PRISM", "-"]


def test_build_shape():
    b = pit.build()
    assert {"kpis", "events", "weekly", "settlement", "health_order"} <= b.keys()
    assert all(e["health"] in b["health_order"] for e in b["events"])
    assert all(e["breakeven"] in {"ABOVE", "BELOW", "NO DEAL", "NO GROSS"} for e in b["events"])


def test_weekly_drops_unfinished_week():
    h = pd.DataFrame({"event_id": ["A"] * 4,
                      "pulled_at": pd.to_datetime(["2026-07-06", "2026-07-08", "2026-07-13", "2026-07-15"], utc=True),
                      "total_gross": [0, 50, 100, 130]})
    w = pit.weekly_revenue(h, today=pd.Timestamp("2026-07-15", tz="UTC"))
    assert str(w.week_start.max().date()) == "2026-07-06" and w.gross.sum() == 50
