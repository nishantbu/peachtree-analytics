import json

import pytest

from pipeline import checks


def site(tmp_path, pages):
    for slug, data in pages.items():
        (tmp_path / slug).mkdir()
        (tmp_path / slug / "data.json").write_text(json.dumps(data))
    return tmp_path


GOOD = {"pit": {"health_order": ["ON SALE"], "events": [{"health": "ON SALE", "breakeven": "NO DEAL", "sold": None}]},
        "tour": {"shows": [{"sold": 3}]}, "festival-report": {"kpis": {"gate_scans": 1}}, "pricing": {"tiers": [{"qty": 1}]}}


def test_checks_pass_on_good_site(tmp_path):
    checks.run(site(tmp_path, GOOD))


def test_checks_reject_negative_tickets(tmp_path):
    bad = {**GOOD, "tour": {"shows": [{"sold": -1}]}}
    with pytest.raises(AssertionError, match="negative"):
        checks.run(site(tmp_path, bad))


def test_checks_reject_unknown_health(tmp_path):
    bad = {**GOOD, "pit": {**GOOD["pit"], "events": [{"health": "GREAT", "breakeven": "ABOVE"}]}}
    with pytest.raises(AssertionError, match="health"):
        checks.run(site(tmp_path, bad))


def test_checks_reject_missing_page(tmp_path):
    with pytest.raises(AssertionError, match="pricing"):
        checks.run(site(tmp_path, {k: v for k, v in GOOD.items() if k != "pricing"}))
