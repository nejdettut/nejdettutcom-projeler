# Tarayıcıda Python ile Veri Analizi

CSV dosyanı yükle ya da örnek veri seç; pandas ile incele, matplotlib ile grafiğini çiz ve arkasındaki Python kodunu öğren. Python tamamen tarayıcıda çalışır: kurulum ve sunucu yoktur, dosyan cihazından çıkmaz.

## Neler yapar?

- Üç örnek veri seti (sınıf notları, aylık satış, hava durumu; kurgusal veriler)
- CSV/TSV yükleme: `;` ayracı, virgüllü ondalık sayı ve Windows-1254 Türkçe karakterler tanınır
- İlk 10 satır, sütun türleri, eksik değerler, `describe()` özeti
- Çizgi, sütun, histogram, dağılım ve pasta grafikleri
- Çalışan kodun aynısını gösterme, kopyalama, `.py` ve PNG olarak indirme
- Kendi pandas kodunu yazıp çalıştırma (çıktı ve grafik yakalama, durdurma, 30 sn sınırı)

Excel kullanıcıları: **Dosya → Farklı Kaydet → CSV UTF-8**.

## Nasıl çalışır?

| Dosya | Görev |
|---|---|
| `app.js` | Arayüz |
| `logic.js` | CSV biçimini tanıma, Python kodu üretme |
| `worker.js` | Pyodide 0.28.3'ü (cdn.jsdelivr.net) Web Worker içinde yükler |
| `runtime.py` | Kodu çalıştırır, çıktıyı, grafikleri ve veri özetini toplar |
| `samples.js` | Örnek veriler |

İlk açılışta yaklaşık 20–30 MB indirilir (Python, NumPy, pandas, matplotlib). Python bellekte hazır kaldığı için sonraki çalıştırmalar beklemez; sonraki ziyaretlerde tarayıcı önbelleği kullanılır.

## Yerelde çalıştırma

Depo kökünde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/veri-gorsellestirici/` adresini aç.
