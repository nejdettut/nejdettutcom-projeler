# JSON · CSV · YAML Dönüştürücü ve Doğrulayıcı

JSON, CSV ve YAML verilerini doğrulayan, biçimlendiren ve birbirine dönüştüren, tamamen tarayıcıda çalışan araç. Veriler cihazdan çıkmaz; `localStorage` içinde yalnızca görünüm ayarları tutulur.

## Özellikler
- Sürükle-bırak, dosya seçme, yapıştırma; otomatik biçim tanıma (en fazla 5 MB)
- Satır/sütun bilgili Türkçe hata mesajları ve "Hataya git"
- JSON güzelleştirme ve sıkıştırma
- JSON ↔ CSV (noktalı sütun adları; `;`, `,` veya Tab; Excel için BOM ve virgüllü ondalık)
- JSON ↔ YAML
- Sıralanabilir ve filtrelenebilir tablo, filtrelenmiş satırları CSV indirme
- Yol sorgusu: `ogrenciler.0.ad`, `ogrenciler[0].ad`, `ogrenciler.*.ad`, `ogrenciler.length`

## Bilinmesi gerekenler
- 500'den fazla satır veya 100'den fazla sütun tablonun ekranında kısaltılır; dönüştürme ve indirme tamdır.
- JavaScript'in güvenle tutamadığı büyük tam sayılar metin olarak korunur.
- YAML yorumları ve takma adları dönüştürmede korunmaz.
- CSV dosyasında tüm değerleri metin bırakmak için "Sayı ve true/false değerlerini tanı" seçeneğini kapatın.

## Dosyalar
- `core.js`: ayrıştırma, doğrulama ve dönüştürme (DOM kullanmaz)
- `app.js`: arayüz
- `index.html`, `style.css`

YAML için [js-yaml 4.1.1](https://github.com/nodeca/js-yaml) jsDelivr üzerinden yüklenir.

## Çalıştırma
Depo kökünde `python3 -m http.server 8000` komutunu çalıştırıp `http://localhost:8000/veri-donusturucu/` adresini açın.
