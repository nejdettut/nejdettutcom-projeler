"""Kira Artış Hesaplayıcı — TBK m.344 ceiling and 5-year projection (standard library only)."""

import json
import math
import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler

PROPERTY_TYPES = ("konut", "isyeri", "catisiz")
MONTH_NAMES = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
               "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
MAX_RENT = Decimal("1000000000")
MAX_BODY = 20000


class InputError(ValueError):
    """User-facing validation error (Turkish message)."""


def parse_number(value, name, minimum=Decimal("0"), maximum=MAX_RENT):
    """Accepts 25000, "25.000", "25.000,50" or "31,13" and returns a Decimal."""
    if isinstance(value, bool) or value is None:
        raise InputError(f"{name} geçerli bir sayı olmalı.")
    if isinstance(value, (int, float)):
        text = str(value)
    else:
        text = str(value).strip().replace(" ", "").replace("₺", "").replace("%", "")
        if "," in text:
            text = text.replace(".", "").replace(",", ".")
        elif re.fullmatch(r"\d{1,3}(\.\d{3})+", text):
            text = text.replace(".", "")
    try:
        number = Decimal(text)
    except InvalidOperation:
        raise InputError(f"{name} geçerli bir sayı olmalı.") from None
    if not number.is_finite() or number < minimum or number > maximum:
        raise InputError(f"{name} {minimum} ile {maximum} arasında olmalı.")
    return number


def parse_month(value, name):
    match = re.fullmatch(r"(\d{4})-(\d{2})", str(value or "").strip())
    if not match or not 1 <= int(match[2]) <= 12 or not 2000 <= int(match[1]) <= 2100:
        raise InputError(f"{name} için ay ve yıl seçin.")
    return int(match[1]), int(match[2])


def month_key(year, month):
    return f"{year:04d}-{month:02d}"


def month_label(year, month):
    return f"{MONTH_NAMES[month - 1]} {year}"


def previous_month(year, month):
    return (year - 1, 12) if month == 1 else (year, month - 1)


def money(value):
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def pick_rate(rates, renewal):
    """A renewal in month M uses the average announced with month M-1 data.

    Returns (rate, data_month_tuple, is_provisional).
    """
    if not isinstance(rates, dict) or not rates or len(rates) > 120:
        raise InputError("TÜFE tablosu boş veya geçersiz.")
    wanted = previous_month(*renewal)
    key = month_key(*wanted)
    if key in rates:
        return parse_number(rates[key], "TÜFE oranı", maximum=Decimal("1000")), wanted, False
    latest = max(rates)
    if key > latest:
        data = parse_month(latest, "TÜFE tablosu")
        return parse_number(rates[latest], "TÜFE oranı", maximum=Decimal("1000")), data, True
    raise InputError(
        f"{month_label(*wanted)} oranı tabloda yok. Oranı TÜİK bülteninden bakıp "
        "“Oranı elle gir” alanına yazın.")


def project(first_rent, inflation, step, years=5):
    """Year 1 is the legal maximum; later renewals follow the inflation assumption."""
    rows, rent, total, rate = [], first_rent, Decimal("0"), inflation
    for index in range(years):
        applied = None
        if index:
            applied = rate
            rent = money(rent * (1 + rate / 100))
            rate = max(Decimal("0"), rate - step)
        yearly = rent * 12
        total += yearly
        rows.append({"rate": None if applied is None else float(applied),
                     "monthly": float(rent), "yearly": float(yearly), "cumulative": float(total)})
    return rows


def calculate(data):
    if not isinstance(data, dict):
        raise InputError("Geçersiz istek.")
    rent = money(parse_number(data.get("rent"), "Mevcut kira", minimum=Decimal("1")))
    renewal = parse_month(data.get("renewal"), "Sözleşme yenileme ayı")
    property_type = data.get("propertyType", "konut")
    if property_type not in PROPERTY_TYPES:
        raise InputError("Taşınmaz türü geçersiz.")
    foreign = data.get("currency", "TRY") == "FX"
    warnings, provisional, data_month = [], False, None

    if data.get("manualRate") not in (None, ""):
        cpi = parse_number(data["manualRate"], "Elle girilen oran", maximum=Decimal("1000"))
    else:
        cpi, data_month, provisional = pick_rate(data.get("rates"), renewal)

    if provisional:
        needed = previous_month(*renewal)
        warnings.append(
            f"{month_label(*needed)} verisi tabloda henüz yok. Sonuç, son veri olan "
            f"{month_label(*data_month)} oranıyla yapılmış bir TAHMİNDİR; TÜİK açıklayınca güncelleyin.")

    applied, basis = cpi, "tufe"
    if data.get("contractRate") not in (None, ""):
        contract = parse_number(data["contractRate"], "Sözleşmedeki oran", maximum=Decimal("1000"))
        if contract < cpi:
            applied, basis = contract, "sozlesme"
        elif contract > cpi and property_type != "catisiz" and not foreign:
            warnings.append("Sözleşmedeki oran yasal tavandan yüksek; aşan kısım geçersizdir, tavan uygulanır.")
        if property_type == "catisiz":
            applied, basis = contract, "sozlesme"

    if property_type == "catisiz":
        warnings.append(
            "Arsa, açık otopark gibi çatısız taşınmazlarda TBK m.344 tavanı uygulanmaz; "
            "sözleşme hükmü geçerlidir. TÜFE sonucu yalnızca fikir vermek içindir.")
    if renewal < (2024, 7) and property_type == "konut":
        warnings.append("11 Haziran 2022 – 1 Temmuz 2024 arasındaki konut yenilemelerinde "
                        "geçici %25 sınırı vardı; bu araç o dönemi hesaplamaz.")
    if foreign:
        applied, basis = Decimal("0"), "doviz"
        warnings.append("Döviz cinsinden kirada, aşırı ifa güçlüğü (TBK m.138) saklı kalmak üzere "
                        "beş yıl geçmeden bedel artırılamaz (TBK m.344/4).")

    new_rent = money(rent * (1 + applied / 100))
    increase = new_rent - rent

    tenancy_years = None
    if data.get("startMonth"):
        start = parse_month(data["startMonth"], "İlk sözleşme ayı")
        months = (renewal[0] - start[0]) * 12 + renewal[1] - start[1]
        if months < 0:
            raise InputError("İlk sözleşme ayı yenileme ayından sonra olamaz.")
        tenancy_years = months // 12
        if tenancy_years >= 5:
            warnings.append(
                "Kira ilişkisi 5 yılı doldurmuş: taraflar kira tespit davası açabilir; mahkeme TÜFE "
                "oranının yanında emsal kiralara ve taşınmazın durumuna bakarak daha yüksek bir bedel belirleyebilir.")
        if tenancy_years >= 10:
            warnings.append(
                "10 yılı aşan ilişkilerde TBK m.347'deki fesih hakkı (uzama süresi ve 3 ay önceden "
                "bildirim koşullarıyla) gündeme gelebilir; bir avukata danışın.")

    demand = None
    if data.get("demand") not in (None, ""):
        asked = money(parse_number(data["demand"], "İstenen kira"))
        excess = asked - new_rent
        demand = {
            "amount": float(asked),
            "rate": float(money((asked - rent) / rent * 100)),
            "excess": float(max(excess, Decimal("0"))),
            "withinLimit": excess <= 0,
        }

    inflation = parse_number(data.get("inflation", 25), "Enflasyon varsayımı", maximum=Decimal("200"))
    step = parse_number(data.get("inflationStep", 0), "Yıllık düşüş", maximum=Decimal("50"))
    if foreign:
        inflation = step = Decimal("0")

    return {
        "rent": float(rent),
        "newRent": float(new_rent),
        "increase": float(increase),
        "yearlyIncrease": float(increase * 12),
        "cpiRate": float(cpi),
        "appliedRate": float(applied),
        "basis": basis,
        "dataMonth": month_label(*data_month) if data_month else None,
        "renewal": month_label(*renewal),
        "provisional": provisional,
        "tenancyYears": tenancy_years,
        "demand": demand,
        "warnings": warnings,
        "projection": [dict(row, year=renewal[0] + i, period=month_label(renewal[0] + i, renewal[1]))
                       for i, row in enumerate(project(new_rent, inflation, step))],
    }


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Allow", "POST, OPTIONS")
        self.end_headers()

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if not 0 < length <= MAX_BODY:
                raise InputError("İstek boş veya çok büyük.")
            data = json.loads(self.rfile.read(length).decode("utf-8"))
            self._send(200, calculate(data))
        except InputError as error:
            self._send(400, {"hata": str(error)})
        except (ValueError, ArithmeticError):
            self._send(400, {"hata": "İstek okunamadı. Girdiğiniz değerleri kontrol edin."})
