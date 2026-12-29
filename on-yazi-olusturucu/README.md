# Ön Yazı (Cover Letter) Oluşturucu

İş ilanı ve kısa deneyim notlarından, ilana özel bir ön yazı hazırlayan web uygulaması.

## Özellikler
- Ton (resmi / samimi / özgüvenli), dil (Türkçe / İngilizce), uzunluk (kısa / orta / uzun)
- Karşılanan ve eksik şartlar, başvuru ipuçları; şarta tıklayınca ilgili cümle seçilir
- Düzenlenebilir metin, en fazla 5 sürüm
- Kopyala, `.txt` indir, Word'de açılabilen `.html` indir, yazdır / PDF
- Taslaklar (en fazla 20) yalnızca tarayıcının `localStorage` alanında saklanır
- "Örnekle doldur" ile hemen deneme

## Nasıl çalışır?
Tarayıcı, form bilgilerini tek bir metin hâline getirip `Lab.aiJSON("on-yazi-olusturucu", ...)` ile nejdettut.com'daki sunucu tarafı ara katmana gönderir.
Sistem mesajı ve sınırlar `apps/web/src/lib/lab/prompts/on-yazi-olusturucu.ts` dosyasındadır. Tarayıcıda API anahtarı bulunmaz.

Yanıt biçimi:
```json
{ "letter": "...", "matchedRequirements": [{ "requirement": "...", "quote": "..." }], "missingRequirements": ["..."], "tips": ["..."] }
```

## Gizlilik
İlan ve deneyim notları metni üretmek için yapay zekâ servisine gönderilir. T.C. kimlik numarası, açık adres gibi bilgileri yazma.

## Çalıştırma
Depo kökünde `python -m http.server` komutunu çalıştır ve `/on-yazi-olusturucu/` adresini aç.
Yapay zekâ ara katmanı yalnızca yayındaki sitede erişilebilir.
