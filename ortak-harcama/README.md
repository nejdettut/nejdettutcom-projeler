# 🤝 Ortak Harcama Bölüştürücü

Ev arkadaşları, tatil ve aile harcamalarını bölüştürür; "X, Y'ye ₺Z ödemeli" biçiminde hesaplaşma listesi çıkarır.

## Özellikler
- Birden fazla grup, tarayıcıda saklanır (`lab:ortak-harcama:data`)
- Eşit, paya göre ya da tutar girerek bölüştürme
- "Ödendi" ile borç ödemesi kaydı
- Özet kopyalama, `.txt` / `.csv` indirme
- Grup kodu (JSON) ile dışa ve içe aktarma

## Nasıl çalışır?
1. Tutarlar tam sayı kuruş olarak tutulur. Bölünemeyen kuruşlar "en büyük kalan" yöntemiyle dağıtılır.
2. Her kişi için bakiye = ödediği − payına düşen.
3. Açgözlü yöntem: en büyük borçlu en büyük alacaklıya öder.
4. 16 kişiye kadar (bakiyesi sıfır olmayanlar), kendi içinde sıfırlanan alt gruplar bit maskesiyle bulunur; böylece transfer sayısı en aza iner. Daha kalabalık gruplarda yalnızca açgözlü yöntem kullanılır (en fazla n−1 transfer, en az olması garanti değildir).

## Dosyalar
- `settle.js` – hesaplama (arayüzden bağımsız)
- `settle.test.js` – birim testleri
- `app.js`, `index.html`, `style.css` – arayüz

## Çalıştırma
```bash
# depo kök klasöründe
python3 -m http.server 8000
# http://localhost:8000/ortak-harcama/

node ortak-harcama/settle.test.js
```

## Not
Hesaplamalar girilen bilgilere dayanır. Uygulama ödeme yapmaz; finansal ya da hukuki danışmanlık vermez. Grup kodu kişi adlarını içerir, yalnızca güvendiğin kişilerle paylaş.
