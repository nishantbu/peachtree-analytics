import json
from datetime import date

import pandas as pd

from pipeline import common


def test_shift_days(tmp_path, monkeypatch):
    (tmp_path / "anchor.txt").write_text("2026-07-08T15:00:00Z")
    monkeypatch.setattr(common, "RAW", tmp_path)
    assert common.shift_days(date(2026, 7, 18)) == 10


def test_write_json_nulls(tmp_path, monkeypatch):
    monkeypatch.setattr(common, "SITE", tmp_path)
    p = common.write_json("x", {"v": [1.0, float("nan")], "t": pd.Timestamp("2026-01-02", tz="UTC")})
    assert json.loads(p.read_text()) == {"v": [1.0, None], "t": "2026-01-02T00:00:00+00:00"}


def test_load_parses_dates():
    d = common.load("pit_marketers")
    assert str(d["mkt_date"].dtype).startswith("datetime64")


def test_load_mixed_date_formats():
    # The roster mixes "2026-12-13" and "2026-12-12 01:00:00"; neither may be lost.
    raw = pd.read_csv(common.RAW / "rc_current.csv").performance_date.notna().sum()
    assert common.load("rc_current").performance_date.notna().sum() == raw


def test_local_day_uses_venue_timezone():
    # A 7pm Central show is stored as 01:00 UTC the next day; it plays on the 11th.
    ts = pd.Series(pd.to_datetime(["2026-12-12T01:00:00Z", "2026-12-11T20:00:00Z"], utc=True))
    tz = pd.Series(["America/Chicago", None])
    assert [d.date().isoformat() for d in common.local_day(ts, tz)] == ["2026-12-11", "2026-12-11"]
