import pandas as pd

from pipeline import festival


def test_refunds_net_out_and_voids_ignored():
    fg = pd.DataFrame({"Action Type": ["Charge", "Refund", "Void"], "Quantity": [2, 1, 5],
                       "Base Gross Price": ["$20.00", "$10.00", "$50.00"]})
    s = festival.signed(fg)
    assert s.qty.sum() == 1 and s.gross.sum() == 10


def test_money_parses_strings():
    assert list(festival.money(pd.Series(["$1,234.50 ", "-$3.00", None]))[:2]) == [1234.5, -3.0]


def test_fnb_top10_sorted():
    top = festival.build()["fnb_top_items"]
    rev = [r["revenue"] for r in top]
    assert len(top) <= 10 and rev == sorted(rev, reverse=True)


def test_scans_hours_0_23():
    assert {r["hour"] for r in festival.build()["scans_by_hour"]} <= set(range(24))
