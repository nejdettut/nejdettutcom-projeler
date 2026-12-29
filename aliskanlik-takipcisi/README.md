# Sağlıklı Alışkanlık Takipçisi ✅

Su, yürüyüş, sebze-meyve, ekran molası, uyku ve kitap okuma alışkanlıklarını günlük takip eden, kurulum ve üyelik istemeyen bir web uygulaması.

## Özellikler
- Hazır ve özel alışkanlıklar, düzenlenebilir günlük hedefler
- Geçmiş tarihe kayıt girme
- Güncel / en uzun seri ve alışkanlık başına 26 haftalık ısı haritası (klavyeyle gezilebilir)
- Son 7 gün grafiği (Chart.js) ve tablo görünümü
- Her gün tekrar eden takvim hatırlatıcısı (.ics)
- JSON yedek / geri yükleme, CSV dışa aktarma
- “Örnekle doldur” (mevcut veriler saklanır, “Örneği kaldır” ile geri gelir)
- Yapay zekâ destekli haftalık değerlendirme

## Nasıl çalışır?
- Veriler tarayıcıda `lab:aliskanlik-takipcisi:data` anahtarıyla `localStorage` içinde tutulur.
- **Seri:** Hedefin art arda tutturulduğu gün sayısı. Bugün henüz tamamlanmadıysa seri bozulmuş sayılmaz.
- **Haftalık yüzde:** Her gün için `en fazla 1 olacak şekilde değer / hedef` oranlarının ortalaması. Alışkanlık eklenmeden önceki günler hesaba katılmaz.
- **Gizlilik:** Yapay zekâya yalnızca tamamlanma yüzdeleri ve hazır alışkanlık adları gider. Özel alışkanlık adları “Özel alışkanlık 1” olarak gönderilir. Gönderilecek metin ekranda görülebilir.
- Hatırlatıcı saati cihazının yerel saatidir. Aynı saatle yeniden içe aktarırsan bazı takvimler olayı günceller, bazıları kopya oluşturabilir.

## Teknoloji
HTML, CSS, saf JavaScript, Chart.js 4.4.1 (jsDelivr). Derleme adımı yok. Yapay zekâ çağrısı nejdettut.com üzerindeki sunucu vekilinden yapılır (`Lab.ai`), depoda anahtar bulunmaz.

## Çalıştırma
Depo kökünde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/aliskanlik-takipcisi/` adresini aç. Yapay zekâ notu için internet bağlantısı ve yayındaki nejdettut.com vekili gerekir.

## Uyarı
Genel sağlıklı yaşam takibi içindir; tıbbi tavsiye, tanı veya tedavi yerine geçmez. Şikâyetin veya sağlık sorunun varsa bir sağlık uzmanına danış.
