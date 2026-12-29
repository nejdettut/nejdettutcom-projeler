# Abonelik ve Fatura Takipçisi

Aboneliklerini ve faturalarını tek yerden takip etmek için küçük bir web uygulaması. Yapay zekâ kullanmaz, sunucuya veri göndermez.

## Ne yapar?

- Kayıt ekleme, düzenleme, silme (geri alınabilir): ad, tür, kategori, tutar, para birimi (TRY/USD/EUR), sıklık (haftalık/aylık/yıllık), sonraki ödeme tarihi, otomatik yenileme.
- Aylık ve yıllık toplam, kategori dağılımı, önümüzdeki 30 günün ödeme takvimi.
- "Kullanmıyorum" işareti ve buna bağlı yıllık tasarruf fırsatı.
- Kayıt başına veya toplu `.ics` takvim hatırlatıcısı.
- JSON ve CSV yedekleme ve geri yükleme.

## Nasıl çalışır?

- Aylık karşılık: haftalık tutar × 52 ÷ 12; yıllık tutar ÷ 12.
- Döviz kurunu kullanıcı girer. Kuru girilmeyen kayıtlar TL toplamlarına katılmaz ve uyarı gösterilir.
- Otomatik yenilenen kayıtların tarihi kendiliğinden ilerler. Elle ödenenler "Ödendi" denene kadar bekler ve tarihi geçince gecikmiş görünür.
- Ayın 29, 30 veya 31'inde kesilen ödemeler kısa aylarda ayın son gününe alınır.
- Veriler `localStorage` içinde `lab:abonelik-takipcisi:v1` anahtarıyla saklanır.
- İndirilen `.ics` dosyası bir kopyadır: kaydı değiştirirsen takvimdeki etkinliği güncellemen ya da silmen gerekir.

## Teknoloji

Düz JavaScript, HTML ve CSS; derleme adımı yoktur.

## Çalıştırma

Depo kök dizininde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/abonelik-takipcisi/` adresini aç.

## Not

Toplamlar girilen tutar ve kurlara dayanan tahminlerdir; finansal danışmanlık değildir.
