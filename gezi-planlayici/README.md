# 🧳 Gezi Planlayıcı

Yer, gün sayısı, bütçe, yolcular, ilgi alanları ve tempoya göre yapay zekâ destekli gezi planı.

## Ne yapar?

- Gün gün sabah / öğle / akşam planı, bölge, maliyet düzeyi ve ulaşım ipucu
- Mevsime uygun, işaretlenebilir bavul listesi (kendi eşyanı ekleyebilirsin)
- Grup toplamı ve kişi başı tahmini bütçe (tutarlar düzenlenebilir, şehirler arası ulaşım hariç)
- Günlük ve genel notlar
- `.md` indirme, panoya kopyalama, yazdırma / PDF

Planlar 1–7 gün arasındadır.

## Nasıl çalışır?

Tarayıcı, form bilgilerini düz metin olarak `Lab.aiJSON("gezi-planlayici", …)` ile nejdettut.com'daki yapay zekâ vekiline gönderir.
Sistem istemi `apps/web/src/lib/lab/prompts/gezi-planlayici.ts` dosyasındadır. Dönen JSON doğrulanıp ekrana basılır.
Plan, notlar ve işaretler `localStorage` içinde (`lab:gezi-planlayici:*`) saklanır. API anahtarı bu depoda yoktur.

## Teknolojiler

Sade HTML, CSS ve JavaScript; derleme adımı yok.

## Çalıştırma

```bash
# depo kök klasöründe
python3 -m http.server 8000
# http://localhost:8000/gezi-planlayici/
```

Yapay zekâ çağrısı için nejdettut.com vekiline erişim gerekir.

## Uyarı

Açılış saatleri, fiyatlar ve seferler güncel olmayabilir. Gitmeden önce resmi kaynaklardan doğrulayın.
