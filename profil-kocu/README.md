# 🌟 Profesyonel Profil Koçu

Profesyonel ağ profilini hedef rolüne göre değerlendiren yapay zekâ destekli küçük bir web uygulaması.

## Ne yapar?

- 100 üzerinden profil puanı ve dört alt puan (başlık, hakkında, deneyim, anahtar kelime uyumu)
- 3 alternatif başlık, yeniden yazılmış hakkında metni, güçlendirilmiş deneyim maddeleri
- Anahtar kelime önerileri (profilinde olanlar ve eksikler) ve yapılacaklar listesi
- Öncesi ve sonrası karşılaştırması, bölüm bazında kopyalama, `.md` indirme, yazdırma

## Nasıl çalışır?

1. Uygulama form alanlarını yapılandırılmış bir metne dönüştürür ve `Lab.aiJSON("profil-kocu", ...)` ile gönderir.
2. Sistem komutu ve sınırlar nejdettut.com tarafındadır: `apps/web/src/lib/lab/prompts/profil-kocu.ts`. Depoda API anahtarı yoktur.
3. Genel puan, alt puanların ağırlıklı ortalamasıdır (başlık %20, hakkında %30, deneyim %30, anahtar kelime %20). Boş bırakılan bölüm 0 sayılır.
4. Taslak, son analiz ve işaretlenen maddeler tarayıcıda `lab:profil-kocu:` anahtarlarıyla saklanır. "Temizle" düğmesi hepsini siler.

Puan yapay zekânın tahminidir; işe alım sonucunu garanti etmez.

## Teknoloji

Derleme adımı olmayan düz HTML, CSS ve JavaScript; ortak `shared/lab.css` ve `shared/lab.js`.

## Çalıştırma

Depo kök dizininde:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000/profil-kocu/` adresini aç. Yapay zekâ yanıtı için `https://www.nejdettut.com/api/lab/profil-kocu` uç noktasına erişim gerekir.
