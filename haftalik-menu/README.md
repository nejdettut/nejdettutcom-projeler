# Haftalık Yemek Planı ve Alışveriş Listesi

Aile büyüklüğü, bütçe, pişirme süresi, tercih edilen öğünler ve sevilmeyen malzemelere göre 7 günlük Türk ev yemeği menüsü ve alışveriş listesi hazırlar.

## Nasıl çalışır?

- Tarayıcı, form bilgilerini `Lab.aiJSON("haftalik-menu", …)` ile nejdettut.com yapay zekâ aracısına gönderir. Sistem yönergesi sunucudadır (`apps/web/src/lib/lab/prompts/haftalik-menu.ts`); bu depoda API anahtarı yoktur.
- Çıktı sınırını aşmamak için menü, öğün sayısına göre 1, 2 ya da 3 istekte üretilir.
- Yapay zekâ her yemeğin malzemelerini verir; alışveriş listesini `app.js` toplar (g/kg ve ml/L birleştirilir). Böylece bir yemek değişince liste de doğru güncellenir.
- Plan, işaretler ve elle eklenen ürünler `localStorage` içinde `lab:haftalik-menu:` anahtarlarıyla saklanır.
- İşaretlenen bir ürünün gereken miktarı sonradan artarsa işareti kalkar.

## Teknoloji

Düz HTML, CSS ve JavaScript; derleme adımı ve ek kütüphane yoktur.

## Çalıştırma

Depo kökünde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/haftalik-menu/` adresini aç. “Örnek haftayı göster” yapay zekâ olmadan da çalışır.

## Uyarı

Tıbbi veya diyet tavsiyesi değildir. Miktarlar tahminidir. Alerjiniz varsa her malzemeyi kendiniz kontrol edin.
