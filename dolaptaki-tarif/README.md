# Dolaptakiyle Ne Pişirsem?

Evdeki malzemelerden 3 Türk ev yemeği tarifi öneren web uygulaması.

## Ne yapar?
- Malzemeleri yazarak veya hızlı seçim listesinden ekletir.
- Süre, kişi sayısı, beslenme tercihi (vejetaryen, vegan, glutensiz, laktozsuz...) ve alerjenleri alır.
- Her tarifte süre, zorluk, evdekiler, eksikler, yapılış ve püf noktası gösterir.
- Kişi sayısına göre miktarları ölçekler.
- Eksikleri alışveriş listesine ekler; favori tarifleri saklar.
- Kopyalama, indirme (`.md` / `.txt`) ve yazdırma sunar.

## Nasıl çalışır?
Tarayıcı, seçimleri tek bir metne dönüştürüp `Lab.aiJSON("dolaptaki-tarif", metin)` ile nejdettut.com'daki sunucu vekiline gönderir. Sistem talimatı sunucudadır (`apps/web/src/lib/lab/prompts/dolaptaki-tarif.ts`); bu depoda API anahtarı yoktur.

Liste, favoriler, form ve son sonuçlar `localStorage` içinde `lab:dolaptaki-tarif:` önekiyle tutulur.

Seçilen alerjenler için tarif metni tarayıcıda ayrıca kelime kökleriyle taranır ve eşleşmede uyarı gösterilir. Bu tarama bir güvence değildir.

## Teknoloji
HTML, CSS, saf JavaScript. Derleme adımı yoktur.

## Çalıştırma
Depo kökünde:

```bash
python3 -m http.server 8000
```

Sonra `http://localhost:8000/dolaptaki-tarif/` adresini aç. Yapay zekâ vekili yalnızca yayındaki ortamda izinliyse yanıt verir.

## Uyarı
Alerjin varsa malzemeleri ve ürün etiketlerini kendin kontrol et.
