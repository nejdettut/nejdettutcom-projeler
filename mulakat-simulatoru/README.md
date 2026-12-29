# 🎤 İş Mülakatı Simülatörü

İş görüşmesi provası: yapay zekâ mülakatçı 6 soru sorar, her cevaba geri bildirim verir ve sonunda puan karnesi hazırlar.

## Özellikler
- Pozisyon, deneyim seviyesi, sektör ve isteğe bağlı iş ilanına göre sorular
- Davranışsal ve teknik sorular sırayla
- Yazarak veya sesle cevap (Web Speech API, `tr-TR`)
- Karne: iletişim, derinlik, STAR yapısı, genel puan, güçlü yönler, gelişim alanları, en zayıf soruya örnek cevap
- Raporu `.md` indirme, kopyalama, yazdırma
- Oturum ve son 5 puan tarayıcıda saklanır (`localStorage`)

## Nasıl çalışır?
Tarayıcı yalnızca kullanıcı girdisini ve konuşma geçmişini `Lab.aiJSON` ile sunucu vekiline gönderir.
Sistem komutu nejdettut.com deposundadır: `apps/web/src/lib/lab/prompts/mulakat-simulatoru.ts`.
API anahtarı bu depoda yoktur.

## Sesle yazma hakkında
Chrome, Edge ve Safari gibi destekleyen tarayıcılarda çalışır; mikrofon izni ve HTTPS (veya localhost) gerekir.
Ses tanımayı tarayıcı yapar ve ses, tarayıcı üreticisinin sunucularında işlenebilir. Desteklenmeyen tarayıcılarda düğme gizlenir, yazarak devam edilir.

## Yerelde çalıştırma
Depo kökünde:

```bash
python3 -m http.server 8000
```

`http://localhost:8000/mulakat-simulatoru/` adresini aç. Yapay zekâ yanıtları için www.nejdettut.com vekiline internet erişimi gerekir.
