from pipeline import pricing


def test_tiers_latest_year_only():
    b = pricing.build()
    assert b["tiers"] and {t["year"] for t in b["tiers"]} == {max(k["event_year"] for k in b["kpi"])}


def test_tiers_carry_price_and_qty():
    assert all(t["price"] > 0 and t["qty"] > 0 for t in pricing.build()["tiers"])
