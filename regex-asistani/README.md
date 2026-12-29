# 🧩 Regex Asistanı

Türkçe tariften düzenli ifade (regex) üreten, var olan desenleri açıklayan ve canlı test eden web aracı.

## Ne yapar?
- **Tarif et:** “TC kimlik no” gibi bir tarif yazarsın; desen, bayraklar, parça parça açıklama ve örnekler gelir.
- **Açıkla:** Bir deseni (`/desen/gi` biçimi de olur) yapıştırırsın; her parçası anlatılır.
- **Hazır desenler:** TC kimlik no, cep ve sabit telefon, e-posta, IBAN, plaka, posta kodu, tarih, saat, TL tutarı, ad soyad, URL, hashtag, güçlü şifre, tekrarlanan sözcük. Yapay zekâya ihtiyaç duymaz.
- **Canlı test:** Eşleşme vurgulama, yakalama grupları, TC kimlik no / IBAN sağlaması.
- **Kod:** JavaScript ve Python parçacığı, lehçe farkı notları, Markdown rapor.

## Nasıl çalışır?
- Test işlemi tarayıcıda JavaScript `RegExp` ile, bir Web Worker içinde yapılır; 2 saniyeyi aşan desen durdurulur.
- Yapay zekânın verdiği örnekler desene karşı tarayıcıda yeniden sınanır.
- Yapay zekâ istekleri nejdettut.com ara katmanına (`/api/lab/regex-asistani`) gider; anahtar tarayıcıya gelmez. Yalnızca tarif ya da desen gönderilir, test metni gönderilmez.
- Son desen, test metni ve kaydedilen desenler yalnızca tarayıcının `localStorage` alanında tutulur.

## Dosyalar
- `index.html`, `style.css`: arayüz
- `app.js`: etkileşim
- `core.js`: regex yardımcıları (kod üretimi, Python dönüşümü, sağlama)
- `library.js`: hazır desenler

## Sınırlar
- Desenler biçim denetler; kaydın gerçekten var olduğunu göstermez (31.02 gibi tarihler de geçer).
- Python dönüşümü yaygın farkları kapsar; `\p{…}` gibi yapılar için kodda uyarı yazılır.

## Yerelde çalıştırma
Depo kökünde `python3 -m http.server 8000`, ardından `http://localhost:8000/regex-asistani/`.
