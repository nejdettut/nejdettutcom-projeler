# Resmî Belgeyi Sade Türkçeye Çevir

Tebligat, sözleşme, resmî yazı veya fatura notunu sade Türkçeye çeviren web uygulaması.

## Ne yapar?

- Belge metnini veya en fazla 3 sayfalık fotoğrafını alır.
- Özet, "senden ne isteniyor", son tarih, yapılacaklar listesi, dikkat notları ve terimler sözlüğü gösterir.
- Son tarih için gün sayacı ve takvim (.ics) dosyası sunar.
- Sonucu kopyalar, `.txt` olarak indirir veya yazdırır.

## Nasıl çalışır?

- Fotoğraflar tarayıcıda en fazla 1600 px JPEG olacak şekilde küçültülür.
- İstek `Lab.ai("belge-sadelestirici", ...)` ile nejdettut.com üzerindeki yapay zekâ aracısına gider. Sistem komutu `apps/web/src/lib/lab/prompts/belge-sadelestirici.ts` dosyasındadır (görsel modu).
- API anahtarı tarayıcıda bulunmaz.

## Gizlilik

Belge, yorumlanmak üzere yapay zekâ servisine gönderilir. Yapıştırılan metinde T.C. kimlik no, IBAN, cep telefonu ve e-posta istenirse gönderilmeden gizlenir; ad, adres ve dosya numarası gizlenmez. Fotoğraflarda gizleme yapılmaz. Tarayıcıda yalnızca sonuçlar saklanır (`lab:belge-sadelestirici:history`, en fazla 8 kayıt).

## Çalıştırma

Depo kökünde:

```bash
python3 -m http.server 8123
```

`http://localhost:8123/belge-sadelestirici/` adresini aç. Yapay zekâ yanıtı için nejdettut.com aracısına erişim gerekir.

## Uyarı

Hukuki danışmanlık değildir. Yapay zekâ hata yapabilir; son tarihi belgenin aslından kontrol edin.
