"""Unit tests: python3 -m unittest discover -s kredi-hesaplayici"""

import importlib.util
import json
import pathlib
import unittest
from decimal import Decimal as D

path = pathlib.Path(__file__).resolve().parent.parent / "api" / "kredi-hesaplayici.py"
spec = importlib.util.spec_from_file_location("loan_api", path)
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)


def request(loan="ihtiyac", amount=100000, rate=3.0, term=12, kkdf=15, bsmv=15, **extra):
    offer = {"monthlyRate": rate, "term": term}
    offer.update(extra.pop("offer", {}))
    body = {"loanType": loan, "amount": amount, "kkdfRate": kkdf, "bsmvRate": bsmv, "offers": [offer]}
    body.update(extra)
    return body


class LoanMathTest(unittest.TestCase):
    def test_installment_matches_annuity_formula(self):
        offer = api.calculate(request())["offers"][0]
        i = 0.03 * 1.30
        expected = 100000 * i / (1 - (1 + i) ** -12)
        self.assertAlmostEqual(float(offer["installment"]), expected, places=2)

    def test_first_row(self):
        row = api.calculate(request())["offers"][0]["schedule"][0]
        self.assertEqual((row["interest"], row["kkdf"], row["bsmv"]), (D("3000.00"), D("450.00"), D("450.00")))

    def test_schedule_is_consistent(self):
        for loan, rate, term in (("ihtiyac", 4.29, 36), ("tasit", 3.1, 48), ("konut", 2.79, 240)):
            offer = api.calculate(request(loan=loan, amount=1234567.89, rate=rate, term=term))["offers"][0]
            rows = offer["schedule"]
            self.assertEqual(len(rows), term)
            self.assertEqual(rows[-1]["balance"], 0)
            self.assertEqual(api.total(rows, "principal"), D("1234567.89"))
            for row in rows:
                self.assertEqual(row["payment"], row["principal"] + row["interest"] + row["kkdf"] + row["bsmv"])
            for row in rows[:-1]:
                self.assertEqual(row["payment"], offer["installment"])
            self.assertLess(abs(rows[-1]["payment"] - offer["installment"]), 30)

    def test_zero_rate(self):
        offer = api.calculate(request(amount=12000, rate=0))["offers"][0]
        self.assertEqual(offer["installment"], D("1000.00"))
        self.assertEqual(offer["totalPayment"], D("12000.00"))
        self.assertEqual(offer["annualEffectiveCost"], 0)

    def test_effective_cost(self):
        offer = api.calculate(request(kkdf=0, bsmv=0, rate=2))["offers"][0]
        self.assertAlmostEqual(offer["annualEffectiveCost"], (1.02 ** 12 - 1) * 100, places=1)
        self.assertEqual(offer["annualEffectiveRate"], round((1.02 ** 12 - 1) * 100, 2))
        with_fee = api.calculate(request(kkdf=0, bsmv=0, rate=2, offer={"allocationFeeRate": 0.5}))["offers"][0]
        self.assertGreater(with_fee["annualEffectiveCost"], offer["annualEffectiveCost"])

    def test_allocation_fee(self):
        offer = api.calculate(request(offer={"allocationFeeRate": 0.5, "otherFees": 100}))["offers"][0]
        self.assertEqual((offer["allocationFee"], offer["allocationTax"], offer["fees"]),
                         (D("500.00"), D("75.00"), D("675.00")))

    def test_full_prepayment(self):
        result = api.calculate(request(prepayment={"month": 6}))
        offer, early = result["offers"][0], result["prepayment"]
        self.assertTrue(early["full"])
        self.assertEqual(early["penalty"], 0)
        self.assertEqual(early["lumpSum"], offer["schedule"][5]["balance"])
        self.assertEqual(early["saving"], early["interestSaved"]
                         + api.total(offer["schedule"][6:], "kkdf") + api.total(offer["schedule"][6:], "bsmv"))

    def test_housing_penalty_thresholds(self):
        base = dict(loan="konut", amount=1000000, rate=2.8, term=60, kkdf=0, bsmv=0)
        self.assertEqual(api.calculate(request(prepayment={"month": 23}, **base))["prepayment"]["penaltyRate"], 2)
        self.assertEqual(api.calculate(request(prepayment={"month": 24}, **base))["prepayment"]["penaltyRate"], 1)

    def test_partial_prepayment_modes(self):
        shorter = api.calculate(request(term=36, prepayment={"month": 6, "amount": 30000, "mode": "term"}))["prepayment"]
        lower = api.calculate(request(term=36, prepayment={"month": 6, "amount": 30000, "mode": "installment"}))
        low, offer = lower["prepayment"], lower["offers"][0]
        self.assertLess(shorter["newTerm"], 36)
        self.assertEqual(low["newTerm"], 36)
        self.assertLess(low["newInstallment"], offer["installment"])
        self.assertGreater(shorter["saving"], low["saving"])
        self.assertGreater(low["saving"], 0)

    def test_three_offers_and_json(self):
        body = request()
        body["offers"] = [{"monthlyRate": r, "term": 24} for r in (3, 3.5, 4)]
        data = json.loads(api.to_json(api.calculate(body)))
        costs = [o["totalCost"] for o in data["offers"]]
        self.assertEqual(costs, sorted(costs))

    def test_rejects_bad_input(self):
        bad = [request(amount=-1), request(term=0), request(term=1.5), request(rate=float("nan")),
               request(loan="x"), request(amount="100"), request(amount=True),
               request(prepayment={"month": 12}), request(rate=10, term=360)]
        body = request()
        body["offers"] = body["offers"] * 4
        bad.append(body)
        for item in bad:
            with self.assertRaises(ValueError):
                api.calculate(item)


if __name__ == "__main__":
    unittest.main()
