# Birikim Hedefi ve Enflasyon Hesaplayıcı

Bugünün parasıyla yazılan bir hedefe ulaşmak için gereken düzenli katkıyı, enflasyon ve getiri varsayımlarıyla hesaplar.

Yayın adresi: https://lab.nejdettut.com/birikim-hedefi

## Özellikler
- Enflasyona göre ayarlanmış hedef, gereken katkı, ay ay projeksiyon (nominal ve bugünün parasıyla)
- Yıllık katkı artışı ve “katkımı %x artırırsam” senaryosu
- Birden fazla hedef (tarayıcıda, `lab:birikim-hedefi:` anahtarlarıyla)
- Grafikler, CSV indirme, özet kopyalama, yazdırma

## Hesap yöntemi
- Yıllık oranlar aylık bileşik orana çevrilir: `(1 + yıllık)^(1/12) - 1`.
- Hedef tarihteki tutar: `hedef × (1 + enflasyon)^(ay/12)`.
- Katkılar dönemin ilk ayının sonunda yatırılır. Haftalık seçimde bir ay 52/12 hafta sayılır.
- Süre ay hesabıyla bulunur (günler dikkate alınmaz), en fazla 50 yıl.
- Reel getiri: `(1 + getiri) / (1 + enflasyon) - 1`.

## Referans enflasyon
TÜİK, Kasım 2026 yıllık TÜFE: **%30,08** (aylık %1,11; 3 Aralık 2026). Kaynak haber:
https://www.forbes.com.tr/ekonomi/kasim-ayi-enflasyonu-yuzde-1-11-yillik-enflasyon-yuzde-30-08-oldu
Güncel veri: https://data.tuik.gov.tr
Bu değer yalnızca referanstır; alanı kullanıcı doldurur. “Örnekle doldur” oranları (%32 getiri, %25 enflasyon) örnek varsayımdır, tahmin değildir.

## Teknoloji
Python (`api/birikim-hedefi.py`, yalnızca standart kütüphane), düz JavaScript, Chart.js (jsDelivr).

## Çalıştırma
`vercel dev` ile depo kökünden çalıştırılır (Python fonksiyonu için gereklidir).

## Uyarı
Yatırım tavsiyesi değildir. Vergi (stopaj), komisyon ve fiyat dalgalanmaları hesaba katılmaz.
