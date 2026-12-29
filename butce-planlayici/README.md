# Aylık Bütçe Planlayıcı

Gelir ve giderlerini ay ay planlayıp gerçekleşenle karşılaştırabileceğin tarayıcı uygulaması.

## Neler yapar?
- Ay seçici; her ay için ayrı gelir ve gider listesi, planlanan ve gerçekleşen tutarlar
- Kalan para, tasarruf oranı ve 50/30/20 karşılaştırması
- Halka (dağılım), çubuk (plan / gerçekleşen) ve aylık gidişat grafikleri
- Önceki ayın planını kopyalama, örnek veri
- CSV indirme ve yükleme (`Ay;Tür;Kategori;Grup;Planlanan;Gerçekleşen`), yazdırma
- İsteğe bağlı yapay zekâ ile 5 tasarruf önerisi

## Hesaplar
- Harcama = İhtiyaç + İstek
- Kalan para = Gelir − Harcama − Birikim kalemleri
- Tasarruf oranı = (Birikim kalemleri + Kalan para) / Gelir

50/30/20 yaygın bir başlangıç kuralıdır, herkese uymayabilir. Bu araç finansal danışmanlık vermez.

## Gizlilik
Veriler tarayıcının `localStorage` alanında (`lab:butce-planlayici:data`) tutulur. "Bütçe önerisi al" düğmesine basıldığında yalnızca kategori toplamları gönderilir; hazır listede olmayan kategori adları "Diğer" olarak birleştirilir, gelir kalemlerinin adları gönderilmez.

## Teknoloji
Düz JavaScript, Chart.js 4 (jsDelivr), `Intl` ile TRY biçimlendirme. Derleme adımı yoktur.

## Çalıştırma
Depo kökünde `python3 -m http.server 8000` komutunu çalıştırıp `http://localhost:8000/butce-planlayici/` adresini aç. Yapay zekâ önerisi nejdettut.com üzerindeki sunucuya bağlanır.
