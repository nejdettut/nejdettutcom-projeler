# İş İlanı Analizi ve Uygunluk Puanı

İş ilanını ve kendi becerilerini gir; yapay zekâ ilanı çözümleyip ne kadar uygun olduğunu göstersin.

## Ne yapar?
- Rol özeti, zorunlu ve "olsa iyi olur" beceriler
- Satır arasındaki beklentiler ve olası uyarı işaretleri
- 100 üzerinden uygunluk puanı ve beceri eşleştirme tablosu
- Eksikler için öğrenme önerileri
- 5 mülakat sorusu ve işverene sorulacak sorular
- Kayıtlı ilanlar (en fazla 20) ve 2–4 ilanı yan yana karşılaştırma
- Raporu kopyalama, `.md` / `.csv` indirme, yazdırma veya PDF

## Nasıl çalışır?
Tarayıcı yalnızca kullanıcının girdiği metni `Lab.aiJSON("is-ilani-analizi", ...)` ile sunucudaki vekile gönderir.
Sistem istemi `nejdettut.com` deposunda `apps/web/src/lib/lab/prompts/is-ilani-analizi.ts` dosyasındadır.
Depoda API anahtarı yoktur.

Analizler ve form taslağı `localStorage` içinde `lab:is-ilani-analizi:` önekiyle saklanır.

## Teknoloji
Düz JavaScript, HTML, CSS, SVG. Derleme adımı yoktur.

## Çalıştırma
Depo kökünde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/is-ilani-analizi/` adresini aç. Yapay zekâ yanıtı için sunucudaki vekile erişim gerekir.

## Uyarı
Puan ve yorumlar yapay zekâ tahminidir; işe alım sonucunu göstermez ve hukuki görüş değildir. Metne kişisel bilgi yazma.
