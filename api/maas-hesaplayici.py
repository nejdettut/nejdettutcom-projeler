"""Brütten nete / netten brüte payroll calculator (Turkey). Standard library only.

All money math is done with Decimal and rounded half-up to kuruş, as on a payslip.
Result is an estimate; see README for sources.
"""
import json
import math
from decimal import Decimal, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler

MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
          "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]

# 2026 defaults. Rates are percentages, amounts are TL.
DEFAULTS = {
    "min_wage": 33030.00,
    "sgk_ceiling": 297270.00,
    "sgk_employee": 14,
    "unemployment_employee": 1,
    "sgk_employer": 21.75,
    "unemployment_employer": 2,
    "stamp_rate": 0.759,
    # [upper limit of cumulative tax base (None = no limit), rate %] - wage income
    "brackets": [[190000, 15], [400000, 20], [1500000, 27], [5300000, 35], [None, 40]],
}

KURUS = Decimal("0.01")
MAX_AMOUNT = 100_000_000


class InputError(ValueError):
    """Invalid user input; the message is shown to the user (Turkish)."""


def money(value):
    return value.quantize(KURUS, rounding=ROUND_HALF_UP)


def to_number(value, label, low=0, high=MAX_AMOUNT):
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise InputError(f"{label} geçerli bir sayı olmalı.")
    try:
        number = float(value)
    except (ValueError, OverflowError):
        raise InputError(f"{label} geçerli bir sayı olmalı.") from None
    if not math.isfinite(number) or number < low or number > high:
        raise InputError(f"{label} {low:,} ile {high:,} arasında olmalı.".replace(",", "."))
    return Decimal(str(number))


def build_params(raw=None):
    raw = raw or {}
    if not isinstance(raw, dict):
        raise InputError("Ayarlar geçersiz.")
    merged = {**DEFAULTS, **raw}
    p = {
        "min_wage": to_number(merged["min_wage"], "Asgari ücret", 1),
        "sgk_ceiling": to_number(merged["sgk_ceiling"], "SGK tavanı", 1),
    }
    for key, label in (("sgk_employee", "SGK işçi oranı"),
                       ("unemployment_employee", "İşsizlik işçi oranı"),
                       ("sgk_employer", "SGK işveren oranı"),
                       ("unemployment_employer", "İşsizlik işveren oranı"),
                       ("stamp_rate", "Damga vergisi oranı")):
        p[key] = to_number(merged[key], label, 0, 40) / 100
    if p["sgk_ceiling"] < p["min_wage"]:
        raise InputError("SGK tavanı asgari ücretten küçük olamaz.")

    rows = merged["brackets"]
    if not isinstance(rows, list) or not 1 <= len(rows) <= 10:
        raise InputError("Vergi dilimleri geçersiz.")
    brackets, previous = [], Decimal(0)
    for index, row in enumerate(rows):
        if not isinstance(row, list) or len(row) != 2:
            raise InputError("Vergi dilimleri geçersiz.")
        limit, rate = row
        rate = to_number(rate, "Vergi oranı", 0, 60) / 100
        if index == len(rows) - 1:
            limit = None
        else:
            limit = to_number(limit, "Dilim üst sınırı", 1, 10 * MAX_AMOUNT)
            if limit <= previous:
                raise InputError("Vergi dilimi sınırları artan sırada olmalı.")
            previous = limit
        brackets.append((limit, rate))
    p["brackets"] = brackets
    return p


def tariff_tax(base, brackets):
    """Total income tax for a cumulative tax base (not rounded)."""
    tax, lower = Decimal(0), Decimal(0)
    for limit, rate in brackets:
        if limit is None or base <= limit:
            return tax + max(base - lower, Decimal(0)) * rate
        tax += (limit - lower) * rate
        lower = limit
    return tax


def min_wage_exemption(month, p):
    """Income tax exemption for calendar month 1..12 (tax on the minimum wage)."""
    mw = p["min_wage"]
    base = mw - money(mw * p["sgk_employee"]) - money(mw * p["unemployment_employee"])
    return money(tariff_tax(base * month, p["brackets"]) - tariff_tax(base * (month - 1), p["brackets"]))


def month_payroll(gross, month, previous_base, p, discount_points=Decimal(0)):
    """One month's payslip. `previous_base` is the cumulative tax base before it."""
    premium_base = min(gross, p["sgk_ceiling"])
    sgk = money(premium_base * p["sgk_employee"])
    unemployment = money(premium_base * p["unemployment_employee"])
    tax_base = gross - sgk - unemployment
    cumulative = previous_base + tax_base
    tax = money(tariff_tax(cumulative, p["brackets"]) - tariff_tax(previous_base, p["brackets"]))
    exemption = min(tax, min_wage_exemption(month, p))
    income_tax = tax - exemption
    stamp_full = money(gross * p["stamp_rate"])
    stamp_exemption = min(stamp_full, money(p["min_wage"] * p["stamp_rate"]))
    stamp = stamp_full - stamp_exemption
    net = gross - sgk - unemployment - income_tax - stamp

    employer_rate = max(p["sgk_employer"] - discount_points / 100, Decimal(0))
    employer_sgk = money(premium_base * employer_rate)
    employer_unemployment = money(premium_base * p["unemployment_employer"])
    return {
        "gross": gross, "sgk": sgk, "unemployment": unemployment,
        "tax_base": tax_base, "cumulative_base": cumulative,
        "tax_before_exemption": tax, "tax_exemption": exemption,
        "income_tax": income_tax, "stamp_exemption": stamp_exemption, "stamp_tax": stamp,
        "net": net, "employer_sgk": employer_sgk,
        "employer_unemployment": employer_unemployment,
        "employer_cost": gross + employer_sgk + employer_unemployment,
    }


def gross_for_net(target, month, previous_base, p):
    """Smallest gross (to the kuruş) whose net reaches `target`. Binary search."""
    floor = int(p["min_wage"] * 100)
    if month_payroll(Decimal(floor) / 100, month, previous_base, p)["net"] > target + KURUS:
        low_net = month_payroll(p["min_wage"], month, previous_base, p)["net"]
        raise InputError(
            f"{MONTHS[month - 1]} ayında asgari ücretli bir çalışanın neti {low_net} TL. "
            "Bunun altında bir net için brüt hesaplanmaz.")
    low, high = floor, floor * 2
    while month_payroll(Decimal(high) / 100, month, previous_base, p)["net"] < target:
        high *= 2
        if high > 1_000_000 * MAX_AMOUNT:
            raise InputError("Bu ayarlarla istenen net ücrete ulaşılamıyor.")
    while low < high:
        middle = (low + high) // 2
        if month_payroll(Decimal(middle) / 100, month, previous_base, p)["net"] >= target:
            high = middle
        else:
            low = middle + 1
    return Decimal(low) / 100


def calculate(body):
    if not isinstance(body, dict):
        raise InputError("İstek geçersiz.")
    p = build_params(body.get("params"))
    mode = body.get("mode", "gross")
    if mode not in ("gross", "net"):
        raise InputError("Hesaplama yönü geçersiz.")
    amount = money(to_number(body.get("amount"), "Maaş", 1))
    raise_rate = to_number(body.get("raise_rate", 0), "Zam oranı", 0, 500) / 100
    raise_month = int(to_number(body.get("raise_month", 7), "Zam ayı", 1, 12))
    discount = to_number(body.get("discount", 2), "İşveren indirimi", 0, 10)
    cumulative = money(to_number(body.get("previous_base", 0), "Önceki kümülatif matrah", 0))

    if mode == "gross" and amount < p["min_wage"]:
        raise InputError(f"Brüt maaş asgari ücretten ({p['min_wage']} TL) düşük olamaz "
                         "(kısmi süreli çalışma hesaplanmaz).")

    months = []
    for month in range(1, 13):
        value = money(amount * (1 + raise_rate)) if raise_rate and month >= raise_month else amount
        gross = value if mode == "gross" else gross_for_net(value, month, cumulative, p)
        row = month_payroll(gross, month, cumulative, p, discount)
        cumulative = row["cumulative_base"]
        months.append({"month": MONTHS[month - 1], **row})

    totals = {key: sum(row[key] for row in months)
              for key in months[0] if key not in ("month", "cumulative_base")}
    as_float = lambda d: {k: (float(v) if isinstance(v, Decimal) else v) for k, v in d.items()}
    return {
        "mode": mode,
        "months": [as_float(row) for row in months],
        "totals": as_float(totals),
        "average_net": float(money(totals["net"] / 12)),
        "average_gross": float(money(totals["gross"] / 12)),
    }


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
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
            if not 0 < length <= 20_000:
                raise InputError("İstek boyutu geçersiz.")
            try:
                body = json.loads(self.rfile.read(length).decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError, RecursionError):
                raise InputError("İstek okunamadı.") from None
            self._send(200, calculate(body))
        except InputError as error:
            self._send(400, {"hata": str(error)})
        except Exception:
            self._send(400, {"hata": "Hesaplama yapılamadı. Girdileri ve ayarları kontrol et."})
