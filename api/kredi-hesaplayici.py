"""Loan calculator for Turkish consumer loans (KKDF + BSMV). Standard library only."""

import json
import math
from decimal import Decimal, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler

CENT = Decimal("0.01")
ZERO = Decimal("0")
LOAN_TYPES = ("ihtiyac", "tasit", "konut")
MAX_BODY = 10_000


def money(value):
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def number(value, label, low, high):
    """Validate a JSON number inside [low, high] and return it as Decimal."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f"{label} alanına geçerli bir sayı gir.")
    if value < low or value > high:
        raise ValueError(f"{label} {low} ile {high} arasında olmalı.")
    return Decimal(str(value))


def whole(value, label, low, high):
    result = number(value, label, low, high)
    if result != result.to_integral_value():
        raise ValueError(f"{label} tam sayı olmalı.")
    return int(result)


def installment(balance, taxed_rate, months):
    """Equal monthly installment; taxed_rate is the monthly rate including KKDF and BSMV."""
    if taxed_rate == 0:
        return money(balance / months)
    factor = (1 + taxed_rate) ** -months
    return money(balance * taxed_rate / (1 - factor))


def build_schedule(balance, rate, kkdf, bsmv, payment, months, first_no=1):
    """Amortization rows. The last row absorbs rounding, or closes early if the debt ends sooner."""
    rows = []
    for index in range(months):
        interest = money(balance * rate)
        kkdf_part = money(interest * kkdf)
        bsmv_part = money(interest * bsmv)
        principal = payment - interest - kkdf_part - bsmv_part
        if principal <= 0 and index < months - 1:
            raise ValueError("Bu faiz ve vadede taksit anaparayı azaltmıyor. Vadeyi veya faizi düşür.")
        if index == months - 1 or principal >= balance:
            principal = balance
        balance -= principal
        rows.append({
            "no": first_no + index,
            "payment": principal + interest + kkdf_part + bsmv_part,
            "principal": principal,
            "interest": interest,
            "kkdf": kkdf_part,
            "bsmv": bsmv_part,
            "balance": balance,
        })
        if balance == 0:
            break
    return rows


def total(rows, key):
    return sum((row[key] for row in rows), ZERO)


def monthly_irr(net_amount, payments):
    """Monthly rate that discounts the payments to the net amount received (bisection)."""
    values = [float(p) for p in payments]
    target = float(net_amount)
    if sum(values) <= target:
        return 0.0

    def present_value(rate):
        discount, result = 1.0, 0.0
        for value in values:
            discount /= 1 + rate
            result += value * discount
        return result

    low, high = 0.0, 1.0
    while present_value(high) > target and high < 1e6:
        high *= 2
    for _ in range(100):
        mid = (low + high) / 2
        if present_value(mid) > target:
            low = mid
        else:
            high = mid
    return (low + high) / 2


def calculate_offer(amount, offer, kkdf, bsmv, position):
    if not isinstance(offer, dict):
        raise ValueError("Teklif bilgisi okunamadı.")
    name = str(offer.get("name") or f"Teklif {position}").strip()[:40]
    rate = number(offer.get("monthlyRate"), f"{name}: aylık faiz (%)", 0, 10) / 100
    term = whole(offer.get("term"), f"{name}: vade (ay)", 1, 360)
    fee_rate = number(offer.get("allocationFeeRate", 0), f"{name}: tahsis ücreti (%)", 0, 5) / 100
    other = money(number(offer.get("otherFees", 0), f"{name}: diğer masraflar", 0, 10_000_000))

    taxed_rate = rate * (1 + kkdf + bsmv)
    payment = installment(amount, taxed_rate, term)
    rows = build_schedule(amount, rate, kkdf, bsmv, payment, term)

    allocation = money(amount * fee_rate)
    allocation_tax = money(allocation * bsmv)
    fees = allocation + allocation_tax + other
    if fees >= amount:
        raise ValueError(f"{name}: masraflar kredi tutarından küçük olmalı.")

    total_payment = total(rows, "payment")
    irr = monthly_irr(amount - fees, [row["payment"] for row in rows])
    return {
        "name": name,
        "monthlyRate": rate * 100,
        "term": term,
        "installment": payment,
        "totalInterest": total(rows, "interest"),
        "totalKkdf": total(rows, "kkdf"),
        "totalBsmv": total(rows, "bsmv"),
        "totalPayment": total_payment,
        "allocationFee": allocation,
        "allocationTax": allocation_tax,
        "otherFees": other,
        "fees": fees,
        "grandTotal": total_payment + fees,
        "totalCost": total_payment + fees - amount,
        "annualEffectiveCost": round(((1 + irr) ** 12 - 1) * 100, 2),
        "annualEffectiveRate": round((float(1 + taxed_rate) ** 12 - 1) * 100, 2),
        "schedule": rows,
    }


def default_penalty_rate(loan_type, remaining_months):
    """Law 6502 art. 37: only fixed-rate housing loans; at most 1% (<=36 months left) or 2%."""
    if loan_type != "konut":
        return ZERO
    return Decimal("0.01") if remaining_months <= 36 else Decimal("0.02")


def simulate_prepayment(offer, request, loan_type, kkdf, bsmv):
    """Pay off (or pay down) the loan right after installment number `month`."""
    term = offer["term"]
    if term < 2:
        raise ValueError("Erken ödeme için vade en az 2 ay olmalı.")
    month = whole(request.get("month"), "Erken ödeme ayı", 1, term - 1)
    rows = offer["schedule"]
    if month >= len(rows):
        raise ValueError("Seçtiğin ayda borç zaten bitmiş.")
    balance = rows[month - 1]["balance"]
    paid_before = total(rows[:month], "payment")

    raw_amount = request.get("amount")
    if raw_amount is None:
        lump, full = balance, True
    else:
        lump = money(number(raw_amount, "Ara ödeme tutarı", 1, 100_000_000))
        full = lump >= balance
        lump = min(lump, balance)

    raw_penalty = request.get("penaltyRate")
    if raw_penalty is None:
        penalty_rate = default_penalty_rate(loan_type, term - month)
    else:
        penalty_rate = number(raw_penalty, "Erken ödeme tazminatı (%)", 0, 10) / 100
    penalty = money(lump * penalty_rate)

    new_rows = []
    mode = request.get("mode", "term")
    if mode not in ("term", "installment"):
        raise ValueError("Ara ödeme türü geçersiz.")
    if not full:
        rate = offer["monthlyRate"] / 100
        rest = balance - lump
        months_left = term - month
        payment = offer["installment"]
        if mode == "installment":
            payment = installment(rest, rate * (1 + kkdf + bsmv), months_left)
        new_rows = build_schedule(rest, rate, kkdf, bsmv, payment, months_left, month + 1)

    new_total = paid_before + lump + penalty + total(new_rows, "payment")
    interest_after = total(rows[month:], "interest") - total(new_rows, "interest")
    return {
        "month": month,
        "full": full,
        "mode": mode,
        "balanceBefore": balance,
        "lumpSum": lump,
        "penaltyRate": penalty_rate * 100,
        "penalty": penalty,
        "payNow": lump + penalty,
        "oldTotal": offer["totalPayment"],
        "newTotal": new_total,
        "saving": offer["totalPayment"] - new_total,
        "interestSaved": interest_after,
        "newTerm": month + len(new_rows),
        "newInstallment": new_rows[0]["payment"] if new_rows else ZERO,
    }


def calculate(body):
    if not isinstance(body, dict):
        raise ValueError("Geçersiz istek.")
    loan_type = body.get("loanType")
    if loan_type not in LOAN_TYPES:
        raise ValueError("Kredi türünü seç.")
    amount = money(number(body.get("amount"), "Kredi tutarı", 100, 100_000_000))
    kkdf = number(body.get("kkdfRate"), "KKDF (%)", 0, 100) / 100
    bsmv = number(body.get("bsmvRate"), "BSMV (%)", 0, 100) / 100
    offers = body.get("offers")
    if not isinstance(offers, list) or not 1 <= len(offers) <= 3:
        raise ValueError("En az 1, en fazla 3 teklif gir.")

    results = [calculate_offer(amount, offer, kkdf, bsmv, i + 1) for i, offer in enumerate(offers)]
    response = {"amount": amount, "loanType": loan_type, "offers": results, "prepayment": None}

    request = body.get("prepayment")
    if request is not None:
        if not isinstance(request, dict):
            raise ValueError("Erken ödeme bilgisi okunamadı.")
        index = whole(request.get("offerIndex", 0), "Teklif", 0, len(results) - 1)
        response["prepayment"] = simulate_prepayment(results[index], request, loan_type, kkdf, bsmv)
    return response


def to_json(data):
    return json.dumps(data, ensure_ascii=False, default=float)


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        data = to_json(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Allow", "POST, OPTIONS")
        self.end_headers()

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if not 0 < length <= MAX_BODY:
                raise ValueError("İstek boş ya da çok büyük.")
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                raise ValueError("İstek okunamadı.")
            self._send(200, calculate(body))
        except ValueError as error:
            self._send(400, {"hata": str(error)})
        except Exception:
            self._send(500, {"hata": "Hesaplama sırasında beklenmeyen bir hata oluştu."})
