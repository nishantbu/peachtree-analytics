"""Shared helpers: read the raw CSVs, keep dates evergreen, write a page's data.json."""
import json
import math
import re
from datetime import date, datetime
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
SITE = ROOT / "site"
DATE_COL = re.compile(r"(_at|_date|timestamp)$")


def load(name: str) -> pd.DataFrame:
    """Read data/raw/<name>.csv; columns named *_at, *_date or *timestamp become UTC datetimes."""
    df = pd.read_csv(RAW / f"{name}.csv")
    for c in df.columns:
        if DATE_COL.search(c):
            df[c] = pd.to_datetime(df[c], utc=True, format="mixed", errors="coerce")
    return df


def shift_days(today: date | None = None) -> int:
    """Whole days from the snapshot's pull date to today, so the demo always reads as current."""
    anchor = pd.Timestamp(Path(RAW / "anchor.txt").read_text().strip()).date()
    return ((today or date.today()) - anchor).days


def shift(df: pd.DataFrame, cols: list[str], days: int) -> pd.DataFrame:
    out = df.copy()
    for c in cols:
        out[c] = out[c] + pd.Timedelta(days=days)
    return out


def rows(df: pd.DataFrame) -> list[dict]:
    """DataFrame to a list of plain dicts; write_json turns NaN/NaT into null."""
    return df.to_dict(orient="records")


def _clean(v):
    if isinstance(v, dict):
        return {str(k): _clean(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_clean(x) for x in v]
    if v is None or v is pd.NaT or v is pd.NA:
        return None
    if isinstance(v, (pd.Timestamp, datetime, date)):
        return v.isoformat()
    if hasattr(v, "item"):  # numpy scalar
        v = v.item()
    if isinstance(v, float) and math.isnan(v):
        return None
    return v


def write_json(slug: str, obj) -> Path:
    p = SITE / slug / "data.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(_clean(obj), separators=(",", ":")), encoding="utf-8")
    return p


def local_day(ts: pd.Series, tz: pd.Series) -> pd.Series:
    """Calendar day at the venue: a 7pm Central show stored as 01:00 UTC still plays on its own date.
    Rows with no time zone keep their UTC date."""
    out = ts.dt.tz_localize(None).dt.normalize()
    for zone in tz.dropna().unique():
        m = tz == zone
        out[m] = ts[m].dt.tz_convert(zone).dt.tz_localize(None).dt.normalize()
    return out
