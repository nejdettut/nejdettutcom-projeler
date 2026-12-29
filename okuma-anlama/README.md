# 📖 Okuma Hızı ve Anlama Testi

3-12. sınıf öğrencileri ve öğretmenleri için okuma hızı (kelime/dakika) ve okuduğunu anlama testi.

## Ne yapar?

- Seçilen sınıf düzeyi ve konuya göre Türkçe okuma metni ile 5 çoktan seçmeli soru üretir.
- İstenirse kendi metnini yapıştırırsın (40-1200 kelime); yalnızca sorular üretilir.
- Okuma süresini ölçer, hızı ve anlama puanını hesaplar, cevapları açıklar.
- Geçmişi tarayıcıda (`localStorage`, `lab:okuma-anlama:*`) tutar; grafik ve CSV sunar.
- Metni ve soruları çalışma kâğıdı olarak yazdırır veya `.txt` indirir.
- "Örnekle doldur" düğmesiyle yüklenen örnek test yapay zekâ olmadan çalışır.

## Hesaplama

- Hız = kelime sayısı / okuma süresi (dakika).
- Etkili hız = hız × (doğru sayısı / soru sayısı).
- Sınıf aralıkları **yaklaşık** değerlerdir; resmî norm ya da tanı ölçütü değildir. `app.js` içindeki `GRADES` tablosundan değiştirilebilir.
- 700 kelime/dk üzerindeki denemeler ve aynı metnin tekrar okunması geçmişe yazılmaz.

## Teknik

Düz HTML, CSS ve JavaScript. Grafikler Chart.js (jsDelivr). Yapay zekâ çağrısı `Lab.aiJSON("okuma-anlama", ...)` ile sunucu tarafındaki vekil üzerinden yapılır; sistem talimatı nejdettut.com deposunda `apps/web/src/lib/lab/prompts/okuma-anlama.ts` dosyasındadır. Depoda API anahtarı bulunmaz.

## Çalıştırma

Depo kök klasöründe:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/okuma-anlama/` adresini aç. Yapay zekâ ile üretim, sunucu vekiline erişim gerektirir.
