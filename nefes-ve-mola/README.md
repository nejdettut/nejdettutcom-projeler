# Nefes ve Mola Asistanı 🌬️

Masa başında çalışanlar ve öğrenciler için sakin bir yardımcı: rehberli nefes egzersizleri, çalışma/mola zamanlayıcısı ve 1 dakikalık mikro molalar.

## Özellikler
- **Nefes:** Kutu nefesi (4-4-4-4), 4-7-8, uzun nefes verme (4-6) ve kendi düzenin. Büyüyüp küçülen daire, isteğe bağlı yumuşak sesler.
- **Çalış & Mola:** Pomodoro benzeri, süreleri ayarlanabilir zamanlayıcı; hazır seçenekler (25/5, 50/10, 40/10).
- **Mikro molalar:** 20-20-20 göz kuralı, boyun, omuz, göğüs, bilek ve ayağa kalkma hareketleri; çizimli adımlar.
- **İstatistik:** Günlük odak, tur, mola ve nefes süreleri; 7 günlük grafik, kopyalama ve CSV indirme.
- **Erişilebilirlik:** Klavye ile kullanım, ekran okuyucu duyuruları, "hareketi azalt" tercihi.

## Nasıl çalışır?
- Zamanlayıcı bitiş saatini saklar; sayfa yenilense de kaldığı yerden sürer.
- Sesler Web Audio ile tarayıcıda üretilir; ses dosyası yoktur.
- Bildirimler yalnızca izin verirsen gönderilir (mobil tarayıcılar için küçük bir `sw.js` kullanılır).
- Veriler yalnızca `localStorage` içinde (`lab:nefes-ve-mola:*`) tutulur, sunucuya gönderilmez.

## Sınırlar
- Uyarı gelebilmesi için sekme açık kalmalıdır. Bilgisayar uyursa uyarı uyanınca gelir.
- iPhone'da Safari sekmesinde tarayıcı bildirimi desteklenmez; sayfa içi uyarı ve ses kullanılır.

## Teknoloji
HTML, CSS, JavaScript (kütüphanesiz), Web Audio, Notifications API, Service Worker.

## Yerelde çalıştırma
Depo kök klasöründe `python -m http.server`, ardından `http://localhost:8000/nefes-ve-mola/`.

## Uyarı
Bu uygulama tıbbi bir araç değildir. Süren kaygı ya da sıkıntı için bir uzmana danış. Acil durumda 112'yi ara.
