# 🏠 Kira Artış Hesaplayıcı

Konut ve çatılı iş yeri kira yenilemelerinde Türk Borçlar Kanunu m.344 tavanını (TÜFE 12 aylık ortalamasına göre değişim) hesaplar ve 5 yıllık projeksiyon gösterir.

## Nasıl çalışır?
- Arayüz: `index.html`, `app.js`, `style.css` (düz JavaScript).
- Hesap: `api/kira-artis-hesaplayici.py` (Vercel Python, yalnızca standart kütüphane).
- Yenileme ayı M için TÜİK'in M-1 ayına ait oranı kullanılır. Bu veri henüz tabloda yoksa son oran kullanılır ve sonuç "tahmini" olarak işaretlenir.
- Sözleşmede daha düşük bir oran varsa o uygulanır. Döviz kiralarında 5 yıl artış yapılmaz.
- Projeksiyonda 1. yıl hesaplanan tavandır; sonraki yıllar kullanıcının enflasyon varsayımıdır.

## Veri kaynağı (erişim: 29 Aralık 2026)
| Veri ayı | Oran (%) |
|---|---|
| Kasım 2025 | 35,91 |
| Aralık 2025 | 34,88 |
| Ocak 2026 | 33,98 |
| Şubat 2026 | 33,39 |
| Mart 2026 | 32,82 |
| Nisan 2026 | 32,43 |
| Mayıs 2026 | 32,24 |
| Haziran 2026 | 32,03 |
| Temmuz 2026 | 31,90 |
| Ağustos 2026 | 31,79 |
| Eylül 2026 | 31,49 |
| Ekim 2026 | 31,23 |
| Kasım 2026 | 31,13 |

- Kasım 2026: TÜİK bülteni, 3 Aralık 2026 (https://veriportali.tuik.gov.tr/tr/press/58299; bültenin kopyası üzerinden doğrulandı).
- Önceki aylar: https://www.demiraydinhukuk.com/post/aralik-2026-kira-artis-orani (hukuk bürosu derlemesi).
- Aralık 2026 verisi 4 Ocak 2027'de açıklanacaktır. Güncellemek için `app.js` içindeki `DEFAULT_RATES` nesnesine satır ekleyin (ve sayfadaki kaynak notunu değiştirin).

## Yerelde çalıştırma
Python fonksiyonu için Vercel CLI gerekir: depo kökünde `vercel dev`, ardından `http://localhost:3000/kira-artis-hesaplayici`.

## Uyarı
Bilgilendirme amaçlıdır, hukuki danışmanlık değildir. Resmî veriden ve bir avukattan doğrulayın.
