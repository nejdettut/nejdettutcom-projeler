# Brütten Nete Maaş Hesaplayıcı (2026)

Brüt maaştan nete, netten brüte 12 aylık bordro tahmini ve işveren maliyeti.

## Nasıl çalışır
- Arayüz: `index.html`, `app.js`, `style.css` (grafik bağımlılıksız SVG).
- Hesap: `/api/maas-hesaplayici.py` (yalnızca Python standart kütüphanesi, `Decimal`, kuruşa yuvarlama).
- Netten brüte: her ay için, istenen neti veren en küçük brüt ikili aramayla bulunur.
- Gelir vergisi kümülatif matrah üzerinden; asgari ücret istisnası takvim ayına göre uygulanır.

## 2026 varsayılanları (erişim: 29 Aralık 2026)
| Parametre | Değer |
|---|---|
| Brüt asgari ücret | 33.030 TL |
| SGK tavanı | 297.270 TL |
| İşçi: SGK / işsizlik | %14 / %1 |
| İşveren: SGK / işsizlik | %21,75 (indirimsiz) / %2 |
| İşveren indirimi | 2 puan (imalat dışı), 5 puan (imalat) |
| Damga vergisi | binde 7,59 |
| Vergi dilimleri | 190.000 %15, 400.000 %20, 1.500.000 %27, 5.300.000 %35, üzeri %40 |

Kaynaklar:
- https://tr.andersen.com/tr/images/pdf/and_02-2026-yili-asgari-ucret.pdf
- https://www.alomaliye.com/2025/12/31/2026-yili-vergi-dilimleri/
- https://www.pwc.com.tr/tr/hizmetlerimiz/vergi/vergi-portali/pratik-bilgiler/oranlar/damga-vergisi-oran-ve-tutarlari.html
- https://www.alomaliye.com/2026/07/29/sgk-primleri-rehberi-2026/
- https://teamso.com/tr/asgari-ucret-gelir-vergisi-istisnasi-2026 (istisna tutarlarını kontrol için)

## Sınırlar
Tahmindir. Engellilik indirimi, BES, sendika aidatı, yan haklar, asgari ücret desteği ve diğer teşvikler, emekli çalışan (SGDP), eksik gün hesaba katılmaz.
1 Ocak 2027'den itibaren asgari ücret brüt 42.966 TL olarak açıklandı; varsayılanlar 2026 içindir.

## Çalıştırma
Vercel'e dağıtıldığında Python fonksiyonu kendiliğinden çalışır. Yerelde arayüz ve API için `vercel dev` kullanılabilir.
