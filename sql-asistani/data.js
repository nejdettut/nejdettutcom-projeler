// Built-in sample databases and beginner exercises.
(function () {
  "use strict";
  function q(v) { return typeof v === "number" ? v : "'" + String(v).replace(/'/g, "''") + "'"; }
  function insert(table, rows) {
    return "INSERT INTO " + table + " VALUES\n" + rows.map(function (r) { return "(" + r.map(q).join(", ") + ")"; }).join(",\n") + ";\n";
  }

  /* --- Okul --- */
  var students = [
    ["Elif", "Yılmaz", 9, "Ankara"], ["Mert", "Kaya", 9, "İzmir"], ["Zeynep", "Demir", 9, "Ankara"], ["Yusuf", "Çelik", 9, "Konya"],
    ["Defne", "Şahin", 9, "İstanbul"], ["Emir", "Aydın", 9, "Ankara"], ["Ada", "Öztürk", 10, "Bursa"], ["Kerem", "Arslan", 10, "Ankara"],
    ["Ecrin", "Doğan", 10, "İzmir"], ["Berat", "Kılıç", 10, "Ankara"], ["Nehir", "Aslan", 10, "Eskişehir"], ["Ömer", "Çetin", 10, "İstanbul"],
    ["Azra", "Kara", 10, "Ankara"], ["Alp", "Koç", 11, "Antalya"], ["İrem", "Kurt", 11, "Ankara"], ["Çınar", "Özkan", 11, "İzmir"],
    ["Asya", "Şimşek", 11, "Ankara"], ["Toprak", "Polat", 11, "Konya"], ["Duru", "Güneş", 11, "İstanbul"], ["Kaan", "Erdoğan", 12, "Ankara"],
    ["Ela", "Bulut", 12, "Bursa"], ["Arda", "Yıldız", 12, "Ankara"], ["Lina", "Aksoy", 12, "İzmir"], ["Umut", "Tekin", 12, "Eskişehir"]
  ].map(function (s, i) { return [i + 1, s[0], s[1], s[2], s[3], 2025 - 6 - s[2]]; });
  var courses = [[1, "Matematik", "Ayşe Korkmaz", 6], [2, "Türkçe", "Hakan Yurt", 5], [3, "Fizik", "Selin Ergin", 4], [4, "Bilişim", "Murat Ak", 2]];
  var grades = [];
  students.forEach(function (s) {
    courses.forEach(function (c) {
      var id = grades.length + 1;
      var score = 45 + ((s[0] * 17 + c[0] * 23 + (s[0] % 5) * 11) % 56);
      grades.push([id, s[0], c[0], 1, score]);
    });
  });
  var school = [
    "CREATE TABLE ogrenciler (\n  id INTEGER PRIMARY KEY,\n  ad TEXT NOT NULL,\n  soyad TEXT NOT NULL,\n  sinif INTEGER NOT NULL,\n  sehir TEXT,\n  dogum_yili INTEGER\n);",
    "CREATE TABLE dersler (\n  id INTEGER PRIMARY KEY,\n  ad TEXT NOT NULL,\n  ogretmen TEXT,\n  haftalik_saat INTEGER\n);",
    "CREATE TABLE notlar (\n  id INTEGER PRIMARY KEY,\n  ogrenci_id INTEGER REFERENCES ogrenciler(id),\n  ders_id INTEGER REFERENCES dersler(id),\n  donem INTEGER,\n  puan INTEGER CHECK (puan BETWEEN 0 AND 100)\n);",
    insert("ogrenciler", students), insert("dersler", courses), insert("notlar", grades)
  ].join("\n");

  /* --- E-ticaret --- */
  var customers = [
    ["Ahmet", "Yıldırım", "Ankara"], ["Fatma", "Özdemir", "İstanbul"], ["Mehmet", "Acar", "İzmir"], ["Ayşe", "Güler", "Ankara"],
    ["Can", "Sezer", "Bursa"], ["Buse", "Taş", "Antalya"], ["Emre", "Uçar", "İstanbul"], ["Gizem", "Aktaş", "Konya"],
    ["Burak", "Ateş", "Ankara"], ["Selin", "Işık", "İzmir"], ["Onur", "Bozkurt", "Adana"], ["Merve", "Çakır", "İstanbul"],
    ["Serkan", "Duman", "Trabzon"], ["Pınar", "Ekinci", "Ankara"], ["Volkan", "Fidan", "Gaziantep"]
  ].map(function (c, i) { return [i + 1, c[0], c[1], c[2], "2025-" + String((i % 12) + 1).padStart(2, "0") + "-" + String((i * 7) % 27 + 1).padStart(2, "0")]; });
  var products = [
    [1, "Kablosuz Kulaklık", "Elektronik", 1299.9, 45], [2, "Mekanik Klavye", "Elektronik", 1850, 20], [3, "Oyuncu Faresi", "Elektronik", 749.5, 60],
    [4, "USB Bellek 128 GB", "Elektronik", 289.9, 150], [5, "SQL Başlangıç Kitabı", "Kitap", 220, 80], [6, "Python ile Programlama", "Kitap", 265, 70],
    [7, "Roman Seti", "Kitap", 540, 25], [8, "Termos", "Ev & Yaşam", 459, 90], [9, "Masa Lambası", "Ev & Yaşam", 615, 35],
    [10, "Filtre Kahve Makinesi", "Ev & Yaşam", 2390, 12], [11, "Sırt Çantası", "Aksesuar", 899, 40], [12, "Akıllı Saat", "Elektronik", 3499, 15]
  ];
  var orderCounts = [8, 7, 6, 5, 4, 3, 3, 2, 2, 2, 1, 1, 1, 0, 0];
  var statuses = ["Teslim edildi", "Teslim edildi", "Kargoda", "Teslim edildi", "Hazırlanıyor", "Teslim edildi", "İptal"];
  var orders = [];
  orderCounts.forEach(function (n, ci) {
    for (var k = 0; k < n; k++) {
      var id = orders.length + 1;
      var month = (id * 5) % 12 + 1, day = (id * 11) % 28 + 1;
      orders.push([id, ci + 1, (id * 7 + ci) % 12 + 1, (id % 3 === 0 ? 2 : 1) + (id % 11 === 0 ? 2 : 0),
        "2026-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0"), statuses[id % statuses.length]]);
    }
  });
  var shop = [
    "CREATE TABLE musteriler (\n  id INTEGER PRIMARY KEY,\n  ad TEXT NOT NULL,\n  soyad TEXT NOT NULL,\n  sehir TEXT,\n  kayit_tarihi TEXT\n);",
    "CREATE TABLE urunler (\n  id INTEGER PRIMARY KEY,\n  ad TEXT NOT NULL,\n  kategori TEXT,\n  fiyat REAL,\n  stok INTEGER\n);",
    "CREATE TABLE siparisler (\n  id INTEGER PRIMARY KEY,\n  musteri_id INTEGER REFERENCES musteriler(id),\n  urun_id INTEGER REFERENCES urunler(id),\n  adet INTEGER,\n  tarih TEXT,\n  durum TEXT\n);",
    insert("musteriler", customers), insert("urunler", products), insert("siparisler", orders)
  ].join("\n");

  window.SqlData = {
    databases: {
      okul: {
        name: "Okul", script: school,
        samples: ["Ankaralı 10. sınıf öğrencilerini listele", "Matematikte en yüksek puanı alan 3 öğrenci", "Her dersin not ortalaması kaç?", "Sınıflara göre öğrenci sayısı"]
      },
      eticaret: {
        name: "E-ticaret", script: shop,
        samples: ["En çok sipariş veren 5 müşteri", "Kategorilere göre toplam ciro", "Hiç sipariş vermemiş müşteriler", "Stoğu 30'un altındaki ürünler"]
      }
    },
    customSample: "CREATE TABLE kitaplar (\n  id INTEGER PRIMARY KEY,\n  ad TEXT,\n  yazar TEXT,\n  sayfa INTEGER\n);\n\nINSERT INTO kitaplar (ad, yazar, sayfa) VALUES\n  ('Çalıkuşu', 'Reşat Nuri Güntekin', 544),\n  ('Kürk Mantolu Madonna', 'Sabahattin Ali', 160),\n  ('Saatleri Ayarlama Enstitüsü', 'Ahmet Hamdi Tanpınar', 382);\n",
    exercises: [
      { db: "okul", title: "İlk SELECT", task: "Tüm öğrencilerin ad ve soyad bilgilerini listele.", hint: "SELECT sütun1, sütun2 FROM tablo;", solution: "SELECT ad, soyad FROM ogrenciler;" },
      { db: "okul", title: "Filtreleme: WHERE", task: "10. sınıftaki öğrencilerin ad ve soyadlarını listele.", hint: "Satırları süzmek için WHERE sinif = ... kullan.", solution: "SELECT ad, soyad FROM ogrenciler WHERE sinif = 10;" },
      { db: "eticaret", title: "Sıralama: ORDER BY", task: "Fiyatı 500 TL'den yüksek ürünlerin adını ve fiyatını, pahalıdan ucuza sırala.", hint: "WHERE ile süz, ORDER BY fiyat DESC ile sırala.", solution: "SELECT ad, fiyat FROM urunler WHERE fiyat > 500 ORDER BY fiyat DESC;", ordered: true },
      { db: "eticaret", title: "Benzersiz sayma", task: "Müşteriler kaç farklı şehirden geliyor? Tek bir sayı döndür.", hint: "COUNT(DISTINCT sütun)", solution: "SELECT COUNT(DISTINCT sehir) FROM musteriler;" },
      { db: "okul", title: "Gruplama: GROUP BY", task: "Her sınıf düzeyinde kaç öğrenci var? Sınıf ve öğrenci sayısını göster.", hint: "SELECT sinif, COUNT(*) ... GROUP BY sinif", solution: "SELECT sinif, COUNT(*) AS sayi FROM ogrenciler GROUP BY sinif;" },
      { db: "eticaret", title: "Ortalama: AVG", task: "Her kategorinin ortalama ürün fiyatını (2 ondalık) kategori adıyla birlikte göster.", hint: "ROUND(AVG(fiyat), 2) ve GROUP BY kategori", solution: "SELECT kategori, ROUND(AVG(fiyat), 2) AS ortalama FROM urunler GROUP BY kategori;" },
      { db: "okul", title: "Tabloları birleştirme: JOIN", task: "Matematik dersinden 70 ve üzeri puan alan öğrencilerin adını, soyadını ve puanını listele.", hint: "notlar tablosunu hem ogrenciler hem dersler ile JOIN et.", solution: "SELECT o.ad, o.soyad, n.puan FROM notlar n JOIN ogrenciler o ON o.id = n.ogrenci_id JOIN dersler d ON d.id = n.ders_id WHERE d.ad = 'Matematik' AND n.puan >= 70;" },
      { db: "eticaret", title: "En çok sipariş verenler", task: "En çok sipariş veren 5 müşterinin adını, soyadını ve sipariş sayısını çoktan aza sırala.", hint: "JOIN + GROUP BY m.id + ORDER BY COUNT(*) DESC + LIMIT 5", solution: "SELECT m.ad, m.soyad, COUNT(*) AS siparis_sayisi FROM musteriler m JOIN siparisler s ON s.musteri_id = m.id GROUP BY m.id ORDER BY siparis_sayisi DESC LIMIT 5;", ordered: true },
      { db: "eticaret", title: "Eşleşmeyenler: LEFT JOIN", task: "Hiç sipariş vermemiş müşterilerin adını ve soyadını listele.", hint: "LEFT JOIN yap, sipariş tarafı NULL olanları seç.", solution: "SELECT m.ad, m.soyad FROM musteriler m LEFT JOIN siparisler s ON s.musteri_id = m.id WHERE s.id IS NULL;" },
      { db: "okul", title: "Grup filtreleme: HAVING", task: "Not ortalaması 75'ten büyük olan öğrencilerin adını, soyadını ve ortalamasını göster.", hint: "Gruplanmış sonucu süzmek için WHERE değil HAVING kullanılır.", solution: "SELECT o.ad, o.soyad, AVG(n.puan) AS ortalama FROM ogrenciler o JOIN notlar n ON n.ogrenci_id = o.id GROUP BY o.id HAVING AVG(n.puan) > 75;" }
    ]
  };
})();
