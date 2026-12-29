# 🗺️ 90 Günlük Kariyer Yol Haritası

Mevcut rolün, becerilerin, hedef rolün, haftalık süren ve öğrenme tarzına göre yapay zekânın 12 haftalık öğrenme planı hazırladığı uygulama.

## Ne yapar?

- Her hafta için hedef, görevler, ücretsiz kaynaklar, mini proje ve kontrol noktası
- Zaman çizelgesi, işaretlenebilir adımlar, ilerleme çubuğu
- `.md` indirme, panoya kopyalama, yazdırma
- Haftalık hatırlatmalı `.ics` takvim dosyası (tarayıcıda üretilir)

## Nasıl çalışır?

1. Form bilgileri `Lab.aiJSON("kariyer-yol-haritasi", ...)` ile nejdettut.com'daki ara katmana gider. Sistem mesajı orada tutulur; anahtar tarayıcıya gelmez.
2. Gelen JSON doğrulanır (12 hafta şartı) ve metindeki bağlantılar temizlenir.
3. Plan ve işaretler `localStorage` içinde `lab:kariyer-yol-haritasi:*` anahtarlarıyla saklanır.

## Teknoloji

HTML, CSS, düz JavaScript. Derleme adımı ve harici kütüphane yok.

## Yerelde çalıştırma

Depo kök klasöründe:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/kariyer-yol-haritasi/` adresini aç. Plan üretmek için yapay zekâ ara katmanına erişim gerekir.

## Not

Planı yapay zekâ hazırlar ve hata yapabilir. Önerilen kaynakların güncel ve ücretsiz olduğunu kontrol et.
