"""Invariants on the built site. A failure stops the deploy, so the last good site stays live."""
import json
from pathlib import Path

PAGES = ["pit", "tour", "festival-report", "pricing"]
BREAKEVEN = {"ABOVE", "BELOW", "NO DEAL", "NO GROSS"}
COUNT_KEYS = ("sold", "distributed", "qty", "tickets", "capacity", "gate_scans", "admission_tickets")


def _walk(obj, path=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from _walk(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from _walk(v, f"{path}[{i}]")
    else:
        yield path, obj


def run(site: Path) -> None:
    for slug in PAGES:
        p = site / slug / "data.json"
        assert p.exists() and p.stat().st_size > 2, f"{slug}: data.json missing or empty"
        data = json.loads(p.read_text(encoding="utf-8"))
        for path, v in _walk(data):
            if path.rsplit(".", 1)[-1] in COUNT_KEYS and isinstance(v, (int, float)):
                assert v >= 0, f"{slug}{path}: negative count {v}"
        if slug == "pit":
            order = set(data["health_order"])
            for e in data["events"]:
                assert e["health"] in order, f"pit: unknown health {e['health']!r}"
                assert e["breakeven"] in BREAKEVEN, f"pit: unknown break-even status {e['breakeven']!r}"
