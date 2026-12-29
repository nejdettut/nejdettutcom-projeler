# Uyku Günlüğü ve Analizi

Uykunu her sabah kaydedip süre, düzen, kalite ve uyku borcunu takip etmeye yarayan tarayıcı uygulaması.

## Neler yapar?
- Yatış ve kalkış saati, uykuya dalma süresi, gece uyanma sayısı, kafein, ekran süresi, kalite (1-5) ve not kaydı. Her gün için tek kayıt tutulur.
- Son 7/14/30/90 günün süre, yatış-kalkış ve kalite grafikleri.
- CSV indirme ve yükleme.
- "Haftalık yorum": son 14 günün sayısal özetinden genel uyku hijyeni önerileri.
- "Örnekle doldur": yalnızca boş günlere örnek veri ekler; tek düğmeyle silinir.

## Hesaplamalar
- Uyku süresi = kalkış − yatış − uykuya dalma süresi. Gece uyanık geçen süre düşülmez; değer tahminidir.
- 14 günlük pencere en son kayıttan geriye doğru sayılır.
- Uyku borcu = kayıtlı gecelerde (hedef − süre) toplamı. Fazla uyku borçtan düşer; kayıtsız günler sayılmaz.
- Düzen = yatış saatinin standart sapması (öğlen referanslı, gece yarısı geçişi sorun olmaz).

## Gizlilik
Veriler `localStorage` içinde (`lab:uyku-gunlugu:*`) tutulur. Yalnızca "Haftalık yorum" düğmesine basılınca sayısal özet sunucuya gönderilir; tarih ve not gönderilmez.

## Teknik
HTML, CSS, JavaScript, Chart.js (jsDelivr). Yapay zekâ çağrısı `Lab.ai("uyku-gunlugu", …)` ile nejdettut.com sunucusu üzerinden yapılır.

## Çalıştırma
Depo kökünde `python3 -m http.server 8000`, ardından `http://localhost:8000/uyku-gunlugu/`.

## Uyarı
Bu araç tıbbi tanı koymaz. Uykusuzluk sürüyorsa ya da horlamaya nefes durmaları eşlik ediyorsa bir doktora başvurun.
