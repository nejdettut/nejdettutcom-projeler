# 🧾 Banka Ekstresi Harcama Analizi

Banka veya kredi kartı ekstresini (CSV) tarayıcıda analiz eden uygulama.
Adres: `https://lab.nejdettut.com/harcama-analizi`

## Ne yapar?
- CSV yükleme / yapıştırma; ayırıcı (`;` `,` sekme `|`), başlık satırı ve sütunlar otomatik tahmin edilir, elle değiştirilebilir.
- `1.234,56`, `1,234.56`, `-45,00 TL`, `45,00-` gibi tutarlar; `GG.AA.YYYY`, `YYYY-AA-GG` tarihleri.
- Kural tabanlı kategorileme (kurallar düzenlenebilir), elle düzeltme, isteğe bağlı yapay zekâ.
- Kategori toplamları, aylık eğilim, en çok harcanan yerler, tekrarlayan ödemeler.
- Özet kopyalama, CSV indirme, yazdırma.

## Gizlilik
Dosya sunucuya yüklenmez. “Yapay zekâ ile kategorile” düğmesine basılırsa yalnızca tanınamayan
açıklamalar ve tutarlar (en fazla 150 satır) gönderilir; 6 haneden uzun rakam dizileri, IBAN ve
e-posta adresleri silinir. Açıklamadaki kişi adları otomatik silinemeyebilir; gönderilecek veri
ekranda önceden görülebilir. Ekstre yalnızca “hatırla” kutusu işaretliyse `localStorage`'da saklanır.

## Teknoloji
Düz JavaScript, Chart.js 4 (jsDelivr). Yapay zekâ isteği `Lab.aiJSON("harcama-analizi", …)` ile
nejdettut.com ara katmanına gider; sistem mesajı `apps/web/src/lib/lab/prompts/harcama-analizi.ts` içindedir.

## Yerelde çalıştırma
Depo kökünde `python3 -m http.server 8000`, sonra `http://localhost:8000/harcama-analizi/`.
(Yapay zekâ ara katmanı yalnızca yayındaki ya da izinli adreslerden yanıt verir.)

## Sınırlar
`.xlsx` ve PDF okunmaz (CSV olarak kaydedin). Tek para birimi (TL) varsayılır. Sonuçlar tahminidir.
