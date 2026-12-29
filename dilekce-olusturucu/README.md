# 🏛️ Resmi Dilekçe Oluşturucu

Okul / öğrenci işleri, belediye, işyeri (izin / istifa), tüketici şikâyeti, apartman yönetimi ve genel başvurular için resmi dilekçe hazırlayan web uygulaması.

## Özellikler
- 6 tür, 21 hazır şablon (yapay zekâ olmadan çalışır)
- Kurum adından otomatik hitap ("... MÜDÜRLÜĞÜNE", "... BAŞKANLIĞINA")
- A4 önizleme, kâğıdın üzerinde düzenleme, geri alma
- Yazdır / PDF (`window.print`), Word (.doc), .txt, panoya kopyalama
- Doldurulmamış alan ve sayfa taşması uyarısı
- İsteğe bağlı yapay zekâ yazımı

## Gizlilik
Bilgiler tarayıcının `localStorage` alanında saklanır ve "Tüm bilgileri sil" ile kaldırılır. Ad soyad, adres ve telefon alanları yapay zekâya gönderilmez. "Yapay zekâ ile yaz" düğmesine basılınca tür, şablon, kurum, konu, açıklama, ek adları ve tarih sunucuya gider. Bu metinlerdeki adın, adresin, telefonun, T.C. kimlik numarası, IBAN ve e-posta gönderilmeden önce yer tutucuyla değiştirilir. Başka kişilerin adları ve diğer ayrıntılar gizlenmez.

## Teknik
Saf HTML, CSS ve JavaScript; derleme adımı yoktur. Yapay zekâ çağrısı `Lab.aiJSON("dilekce-olusturucu", ...)` ile yapılır; sistem talimatı nejdettut.com deposunda `apps/web/src/lib/lab/prompts/dilekce-olusturucu.ts` dosyasındadır.

## Çalıştırma
Depo kök dizininde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/dilekce-olusturucu/` adresini aç. Yapay zekâ özelliği sunucudaki vekil uca ihtiyaç duyar.

## Uyarı
Bu araç hukuki danışmanlık vermez. Hukuki konularda bir avukata danışın.
