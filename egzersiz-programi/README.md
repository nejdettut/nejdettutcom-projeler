# Kişisel Egzersiz Programı 🏃

Hedefine, seviyene ve imkânlarına göre haftalık egzersiz planı hazırlayan, sesli sayaçlı web uygulaması.

## Ne yapar?
- Hedef (genel sağlık, kondisyon, esneklik, güç), seviye, haftalık gün, süre, ekipman ve kısıtlar seçilir.
- Yapay zekâ JSON biçiminde plan döndürür: hareket adı, set/tekrar veya süre, dinlenme, form ipucu, kolay ve zor alternatif.
- Gün kartları, sesli aralık sayacı, hareket işaretleme ve haftalık seri takibi vardır.
- Plan kopyalanabilir, `.txt` olarak indirilebilir veya yazdırılabilir.

## Nasıl çalışır?
- Arayüz düz HTML/CSS/JavaScript ile yazıldı, derleme adımı yoktur.
- Yapay zekâ çağrısı `Lab.aiJSON("egzersiz-programi", ...)` ile sunucu tarafındaki aracıdan geçer; tarayıcıda API anahtarı yoktur.
- Sistem yönergesi: nejdettut.com deposunda `apps/web/src/lib/lab/prompts/egzersiz-programi.ts`.
- Veriler yalnızca tarayıcında (`localStorage`, `lab:egzersiz-programi:*`) saklanır.
- Haftalık seri: planlanan gün sayısına ulaşılan ardışık haftalar. Süren hafta henüz tamamlanmadıysa seri bozulmaz.

## Çalıştırma
Depo kökünde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/egzersiz-programi/` adresini aç. Yapay zekâ olmadan denemek için “Hazır örnek planı gör” düğmesini kullan.

## Uyarı
Bu uygulama tıbbi öneri vermez. Sağlık sorunun varsa doktoruna danış; ağrı hissedersen dur.
