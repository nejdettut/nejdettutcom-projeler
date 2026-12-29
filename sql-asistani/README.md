# SQL Sorgu Asistanı ve Oyun Alanı

Türkçe soru sor, yapay zekâ SQL yazsın, sorgu tarayıcında çalışsın.

## Özellikler
- Örnek veritabanları: **Okul** (ogrenciler, dersler, notlar) ve **E-ticaret** (musteriler, urunler, siparisler). Veriler hayalîdir.
- Kendi `CREATE TABLE` + `INSERT` betiğini yapıştırma ya da `.sql` dosyası yükleme
- Şema görüntüleyici, SQL düzenleyici, sorgu geçmişi, CSV indirme / kopyalama
- 10 başlangıç alıştırması; sonuç kümeleri karşılaştırılarak kontrol edilir (sütun adı ve sırası önemsizdir, satır sırası yalnızca sıralama istenen sorularda önemlidir)

## Nasıl çalışır?
- `worker.js`: sql.js (SQLite WASM, cdn.jsdelivr.net) bir Web Worker içinde çalışır. Uzun süren sorgu zaman aşımıyla durdurulur; sayfa donmaz.
- Yapay zekâya şema, soru ve (kutu işaretliyse) her tablodan 3 örnek satır gönderilir. Yanıt `{sql, explanation}` biçimindedir.
- Yapay zekânın ürettiği sorgular yalnızca okuma modunda çalışır (tek `SELECT`/`WITH`, `PRAGMA query_only`).
- Sistem istemi nejdettut.com deposundadır: `apps/web/src/lib/lab/prompts/sql-asistani.ts`.
- Geçmiş, ilerleme ve kendi betiğin yalnızca tarayıcında (`localStorage`, `lab:sql-asistani:*`) saklanır. Elle yaptığın veri değişiklikleri sayfa yenilenince sıfırlanır.

## Çalıştırma
Depo kökünde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/sql-asistani/` adresini aç. Yapay zekâ özelliği `www.nejdettut.com` üzerindeki sunucuyu kullanır; alıştırmalar ve elle sorgulama onsuz da çalışır.
