"""Savings goal + inflation calculator (Vercel Python runtime, standard library only)."""
import json
import math
from datetime import date
from http.server import BaseHTTPRequestHandler

# frequency -> (months between deposits, deposits per simulated month, Turkish label)
FREQUENCIES = {
    "weekly": (1, 52 / 12, "Haftalık"),
    "monthly": (1, 1.0, "Aylık"),
    "quarterly": (3, 1.0, "3 ayda bir"),
    "semiannual": (6, 1.0, "6 ayda bir"),
    "yearly": (12, 1.0, "Yıllık"),
}
MAX_MONTHS = 600
MAX_AMOUNT = 1e12


def number(data, key, label, low, high, default=None):
    value = data.get(key, default)
    if value is None or value == "":
        value = default
    if value is None:
        raise ValueError(f"{label} alanı zorunlu.")
    try:
        value = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{label} sayı olmalı.")
    if not math.isfinite(value) or value < low or value > high:
        raise ValueError(f"{label} {low:,.0f} ile {high:,.0f} arasında olmalı.".replace(",", "."))
    return value


def parse_date(text, label):
    try:
        return date.fromisoformat(str(text))
    except ValueError:
        raise ValueError(f"{label} geçerli bir tarih olmalı.")


def months_between(start, end):
    return (end.year - start.year) * 12 + (end.month - start.month)


def add_months(start, count):
    index = start.year * 12 + start.month - 1 + count
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def monthly_rate(annual_pct):
    return (1 + annual_pct / 100) ** (1 / 12) - 1


def deposit_weight(month, step, per_month, yearly_increase):
    """Deposit in a given month (1-based) for a first-period payment of 1."""
    if (month - 1) % step:
        return 0.0
    return per_month * (1 + yearly_increase / 100) ** ((month - 1) // 12)


def required_payment(goal_nominal, savings, months, rate, step, per_month, yearly_increase):
    """Payment per period so that the balance equals goal_nominal after `months`."""
    factor = sum(
        deposit_weight(m, step, per_month, yearly_increase) * (1 + rate) ** (months - m)
        for m in range(1, months + 1)
    )
    gap = goal_nominal - savings * (1 + rate) ** months
    if gap <= 0:
        return 0.0
    return math.ceil(gap / factor * 100 - 1e-6) / 100


def project(savings, payment, months, rate, step, per_month, yearly_increase):
    """Month-end rows: (month, deposit, balance, invested)."""
    rows, balance, invested = [], savings, savings
    for m in range(1, months + 1):
        deposit = payment * deposit_weight(m, step, per_month, yearly_increase)
        balance = balance * (1 + rate) + deposit
        invested += deposit
        rows.append((m, deposit, balance, invested))
    return rows


def first_reach(rows, goal, inflation_rate):
    for m, _, balance, _ in rows:
        if balance >= goal * (1 + inflation_rate) ** m - 0.5:
            return m
    return None


def calculate(data):
    if not isinstance(data, dict):
        raise ValueError("Geçersiz istek.")
    goal = number(data, "goal", "Hedef tutar", 1, MAX_AMOUNT)
    savings = number(data, "savings", "Mevcut birikim", 0, MAX_AMOUNT, 0)
    annual_return = number(data, "annualReturn", "Beklenen yıllık getiri", -50, 300)
    inflation = number(data, "inflation", "Beklenen yıllık enflasyon", -20, 300)
    increase = number(data, "yearlyIncrease", "Yıllık katkı artışı", 0, 300, 0)
    extra = number(data, "extraPct", "Ek katkı yüzdesi", 0, 500, 10)
    frequency = data.get("frequency", "monthly")
    if frequency not in FREQUENCIES:
        raise ValueError("Katkı sıklığı geçersiz.")
    start = parse_date(data.get("today") or date.today().isoformat(), "Bugünün tarihi")
    target = parse_date(data.get("targetDate"), "Hedef tarihi")
    months = months_between(start, target)
    if months < 1:
        raise ValueError("Hedef tarihi en az gelecek ay olmalı.")
    if months > MAX_MONTHS:
        raise ValueError("Hedef tarihi en fazla 50 yıl sonrası olabilir.")

    step, per_month, label = FREQUENCIES[frequency]
    rate, inflation_rate = monthly_rate(annual_return), monthly_rate(inflation)
    goal_nominal = goal * (1 + inflation_rate) ** months
    if goal_nominal > 1e18:
        raise ValueError("Bu varsayımlarla sonuç hesaplanamayacak kadar büyüyor. Süreyi veya oranları azalt.")

    payment = required_payment(goal_nominal, savings, months, rate, step, per_month, increase)
    rows = project(savings, payment, months, rate, step, per_month, increase)
    _, _, final, invested = rows[-1]

    boosted_payment = round(payment * (1 + extra / 100), 2)
    horizon = months + MAX_MONTHS
    boosted = project(savings, boosted_payment, horizon, rate, step, per_month, increase)
    reach = first_reach(boosted, goal, inflation_rate) if goal * (1 + inflation_rate) ** horizon < 1e300 else None
    boosted_final = boosted[months - 1][2]
    deflator = (1 + inflation_rate) ** months

    schedule = [
        {
            "month": add_months(start, m),
            "deposit": round(deposit, 2),
            "invested": round(total, 2),
            "balance": round(balance, 2),
            "real": round(balance / (1 + inflation_rate) ** m, 2),
            "goal": round(goal * (1 + inflation_rate) ** m, 2),
            "boosted": round(boosted[m - 1][2], 2),
        }
        for m, deposit, balance, total in rows
    ]
    flat_payment = required_payment(goal, savings, months, rate, step, per_month, increase)

    return {
        "months": months,
        "frequencyLabel": label,
        "payment": payment,
        "lastPayment": round(payment * (1 + increase / 100) ** ((months - 1) // 12), 2),
        "monthlyEquivalent": round(payment * per_month / step, 2),
        "paymentWithoutInflation": flat_payment,
        "goalNominal": round(goal_nominal, 2),
        "inflationExtra": round(goal_nominal - goal, 2),
        "savingsFutureValue": round(savings * (1 + rate) ** months, 2),
        "totalContributions": round(invested - savings, 2),
        "totalReturns": round(final - invested, 2),
        "finalBalance": round(final, 2),
        "finalReal": round(final / deflator, 2),
        "realReturnPct": round(((1 + annual_return / 100) / (1 + inflation / 100) - 1) * 100, 2),
        "whatIf": {
            "pct": extra,
            "payment": boosted_payment,
            "finalBalance": round(boosted_final, 2),
            "finalReal": round(boosted_final / deflator, 2),
            "surplus": round(boosted_final - goal_nominal, 2),
            "reachMonth": add_months(start, reach) if reach else None,
            "monthsEarlier": months - reach if reach else None,
        },
        "schedule": schedule,
    }


class handler(BaseHTTPRequestHandler):
    def _send(self, status, body=None):
        payload = b"" if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):
        self._send(204)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 10_000:
                raise ValueError("Geçersiz istek.")
            try:
                data = json.loads(self.rfile.read(length).decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                raise ValueError("İstek okunamadı.")
            self._send(200, calculate(data))
        except ValueError as error:
            self._send(400, {"hata": str(error)})
        except OverflowError:
            self._send(400, {"hata": "Sayılar çok büyük. Süreyi veya oranları azalt."})
