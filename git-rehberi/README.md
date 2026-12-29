# 🌿 Git Komut Rehberi

Git'te başına geleni Türkçe anlat; hangi komutları çalıştıracağını, ne kadar riskli olduğunu ve nasıl geri alacağını gör.

## Özellikler
- **Durumunu anlat:** yapay zekâ `{ summary, commands[{cmd, explanation}], risk, warnings, undo }` yapısında yanıt verir.
- **Güvenlik ağı:** `reset --hard`, zorla push, `git clean -f` gibi komutlarda tarayıcı, riski yükseltip uyarı ekler.
- **Kopya kâğıdı:** 5 grupta aranabilir senaryolar (`data.js`). Sayfa açıldıktan sonra internet gerektirmez.
- **Görsel anlatım:** commit, branch, merge, rebase, revert ve reset için adım adım SVG grafiği.

## Teknoloji
Derleme adımı olmayan saf HTML, CSS ve JavaScript. Yapay zekâ çağrısı `Lab.aiJSON("git-rehberi", ...)` ile sunucu tarafındaki vekil üzerinden yapılır; istem (prompt) nejdettut.com deposunda `apps/web/src/lib/lab/prompts/git-rehberi.ts` dosyasındadır. Tarayıcıda API anahtarı yoktur.

## Çalıştırma
Depo kökünde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/git-rehberi/` adresini aç. Yapay zekâ sekmesi, `www.nejdettut.com/api/lab/` vekiline erişim ister; diğer iki sekme bağımsız çalışır.

## Not
Yapay zekâ hata yapabilir. Özellikle yüksek riskli komutlardan önce `git status` ile durumunu kontrol et ve gerekirse deponun bir kopyasını al.
