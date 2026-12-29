# nejdettutcom-projeler

[nejdettut.com/projeler](https://www.nejdettut.com/projeler) sayfasındaki uygulamaların açık kaynak kodu.
Her klasör ayrı bir uygulamadır ve `https://lab.nejdettut.com/<klasör>` adresinde çalışır.

- **Arayüz:** HTML + CSS + JavaScript (bazı uygulamalarda tarayıcıda Python / Pyodide)
- **Sunucu:** Vercel Python fonksiyonları (`api/*.py`, yalnızca standart kütüphane)
- **Yapay zekâ:** Anahtarlar tarayıcıya hiç gelmez. İstekler nejdettut.com'daki sunucu tarafı ara katmana (`/api/lab/<uygulama>`) gider; sistem mesajı ve sınırlar orada tutulur.

Ortak dosyalar: `shared/lab.css` (tasarım), `shared/lab.js` (`Lab.ai`, `Lab.py`, `Lab.md` yardımcıları).

Yerelde denemek için: `npx serve .` ya da `python -m http.server`.
