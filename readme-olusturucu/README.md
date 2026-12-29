# README Oluşturucu

Proje bilgilerinden GitHub için düzenli bir `README.md` hazırlayan web uygulaması.

## Ne yapar?

- Proje adı, tanım, özellikler, teknolojiler, kurulum/çalıştırma komutları, kullanım ve lisans bilgilerini formdan alır.
- **Yapay zekâ ile yaz:** bilgiler sunucudaki yapay zekâ aracısına gönderilir, README metni geri gelir.
- **Şablondan üret:** yapay zekâ kullanmadan, tamamen tarayıcıda README oluşturur.
- Türkçe veya İngilizce çıktı; rozet, içindekiler, ekran görüntüsü, katkı ve yol haritası bölümleri açılıp kapatılabilir.
- Markdown düzenleyici ile canlı önizleme yan yana (telefonda sekmeli).
- `README.md` indirme, panoya kopyalama, önceki sürüme dönme.

## Nasıl çalışır?

- `app.js` düz tarayıcı JavaScript'idir; derleme adımı yoktur.
- Yapay zekâ çağrısı `Lab.ai("readme-olusturucu", ...)` ile yapılır. Sistem istemi nejdettut.com deposundaki `apps/web/src/lib/lab/prompts/readme-olusturucu.ts` dosyasındadır; tarayıcıda API anahtarı bulunmaz.
- Önizleme ortak `Lab.md` üzerine kurulu; kod bloğu, alıntı, rozet ve görseller `app.js` içinde işlenir. Önizleme yaklaşık bir görünümdür, GitHub'daki görünüm biraz farklı olabilir.
- Form ve metin `localStorage` içinde `lab:readme-olusturucu:state` anahtarında saklanır.

## Çalıştırma

Depo kökünde:

```bash
python3 -m http.server 8000
```

Sonra `http://localhost:8000/readme-olusturucu/` adresini aç. Yapay zekâ modu sunucu aracısına erişim ister; şablon modu onsuz da çalışır.

## Not

Lisans seçtiysen depoya ilgili `LICENSE` dosyasını ayrıca ekle.
