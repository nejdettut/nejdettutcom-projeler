# Kredi Hesaplayıcı (İhtiyaç, Taşıt, Konut)

KKDF ve BSMV dahil taksit, ödeme planı, yıllık efektif maliyet, üç teklif karşılaştırma ve erken ödeme simülasyonu.

## Nasıl çalışır
- Taksit: `A = P·i / (1 − (1+i)^−n)`; `i = aylık faiz × (1 + KKDF + BSMV)`.
- Her ay: faiz = kalan × oran; KKDF ve BSMV faiz üzerinden; anapara = taksit − faiz − vergiler. Kuruş farkı son taksite yansır.
- Yıllık efektif maliyet: kredi tutarından masraflar düşülür, taksitlerin iç verim oranı bulunur ve yıllığa çevrilir.
- Tahsis ücretine de formdaki BSMV oranı uygulanır (istisnalı konut kredisinde %0). Bu bir varsayımdır.
- Erken ödeme, seçilen taksit ödendikten hemen sonra yapılmış sayılır (ara gün faizi hesaplanmaz).

## Varsayılan oranlar (erişim: 29.12.2026)
| Kredi | KKDF | BSMV |
|---|---|---|
| İhtiyaç, taşıt | %15 | %15 |
| Konut (adına kayıtlı konutu olmayan) | %0 | %0 |
| Konut (konutu olan) | %0 | %15 |

Kaynaklar:
- KKDF: https://www.parasut.com/blog/kkdf-nedir-nasil-hesaplanir
- BSMV %15 (7345 sayılı CB Kararı, RG 07.07.2023): https://www.gureli.com.tr/sirkuler/vergi-sirkuleri-58-tuketici-kredi-faizlerinden-alinan-bsmv-orani-yuzde-15e-cikarilmistir/
- Konut BSMV istisnası (7491 sayılı Kanun): https://www.emlakhaberajansi.com/ikinci-konut-kredisinde-yuzde-15-bsmv-taksit-ne-kadar-artiyor.html
- Erken ödeme tazminatı (6502 m. 37): https://emrahkaratay.av.tr/konut-kredisi-erken-odeme-tazminati/
- Tahsis ücreti: https://www.hesapkurdu.com/ihtiyac-kredisi/rehber/kredi-tahsis-ucreti-nedir
- Vade sınırı (BDDK 17.12.2026, 11620): https://www.alomaliye.com/2026/12/18/tuketici-kredilerinde-yeni-vade-sinirlari/

Kaynakların çoğu ikincil (sektör/danışmanlık) sayfalarıdır; resmi metinden teyit edilmelidir.

## Teknoloji
Python standart kütüphanesi (`/api/kredi-hesaplayici.py`), sade JavaScript, Chart.js (jsDelivr).

## Çalıştırma ve test
```bash
vercel dev                                            # arayüz + Python API
python3 -m unittest discover -s kredi-hesaplayici     # matematik testleri
```

**Uyarı:** Sonuçlar tahmindir, finansal danışmanlık değildir.
