/* Örnek veri setleri (tamamı kurgusaldır). */
window.SAMPLES = [
  {
    id: "notlar", title: "Sınıf notları", emoji: "🎓", filename: "sinif_notlari.csv",
    info: "24 öğrenci, 3 ders, eksik notlar var",
    chart: { kind: "bar", x: "Şube", y: "Matematik", agg: "mean" },
    text: [
      "Öğrenci,Şube,Matematik,Fen,Türkçe,Devamsızlık",
      "Ö01,5-A,78,82,90,2", "Ö02,5-A,65,70,75,4", "Ö03,5-A,92,88,95,0", "Ö04,5-A,45,55,62,7",
      "Ö05,5-A,83,79,,1", "Ö06,5-A,70,68,80,3", "Ö07,5-A,88,91,85,1", "Ö08,5-A,56,60,72,5",
      "Ö09,5-B,95,93,89,0", "Ö10,5-B,61,,70,6", "Ö11,5-B,74,77,81,2", "Ö12,5-B,82,85,78,1",
      "Ö13,5-B,39,48,55,9", "Ö14,5-B,68,72,66,4", "Ö15,5-B,90,86,92,0", "Ö16,5-B,77,80,84,2",
      "Ö17,5-C,85,84,88,1", "Ö18,5-C,52,58,64,8", "Ö19,5-C,,75,79,3", "Ö20,5-C,73,69,71,2",
      "Ö21,5-C,98,96,94,0", "Ö22,5-C,64,66,73,5", "Ö23,5-C,80,78,86,1", "Ö24,5-C,59,63,68,4"
    ].join("\n")
  },
  {
    id: "satis", title: "Aylık satış", emoji: "🛒", filename: "aylik_satis.csv",
    info: "Bir kırtasiyenin 12 ayı, 3 kategori",
    chart: { kind: "line", x: "Ay", y: "Ciro", agg: "sum" },
    text: (function () {
      var months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
      var units = { "Kırtasiye": [120, 135, 128, 110, 105, 70, 55, 140, 390, 210, 160, 150], "Kitap": [80, 95, 90, 88, 76, 60, 72, 85, 180, 130, 115, 140], "Oyuncak": [40, 35, 42, 90, 55, 65, 60, 38, 45, 50, 62, 130] };
      var price = { "Kırtasiye": 45, "Kitap": 120, "Oyuncak": 210 };
      var rows = ["Ay,Kategori,Adet,Ciro"];
      months.forEach(function (m, i) {
        Object.keys(units).forEach(function (k) { rows.push([m, k, units[k][i], units[k][i] * price[k]].join(",")); });
      });
      return rows.join("\n");
    })()
  },
  {
    id: "hava", title: "Hava durumu", emoji: "⛅", filename: "hava_durumu.csv",
    info: "30 günlük örnek; Türkçe Excel biçimi (; ve virgüllü sayı)",
    chart: { kind: "line", x: "Gün", y: "En yüksek (°C)", agg: "none" },
    text: (function () {
      var rows = ["Gün;En yüksek (°C);En düşük (°C);Yağış (mm);Durum"];
      var high = [8.5, 9.1, 7.4, 6.0, 5.2, 6.8, 9.9, 11.3, 12.0, 10.4, 8.8, 7.1, 6.5, 7.9, 9.4, 12.6, 13.8, 14.2, 11.0, 9.3, 8.1, 8.7, 10.9, 13.1, 14.9, 15.4, 13.7, 12.2, 11.8, 12.9];
      var rain = [0, 0, 2.4, 6.1, 3.0, 0, 0, 0, 0, 1.2, 4.5, 8.3, 0.6, 0, 0, 0, 0, 0, 5.7, 9.2, 2.1, 0, 0, 0, 0, 0, 1.9, 3.3, 0, 0];
      high.forEach(function (h, i) {
        var low = Math.round((h - 6 - (i % 4) * 0.7) * 10) / 10;
        var state = rain[i] > 0 ? "Yağışlı" : h >= 11 ? "Güneşli" : "Bulutlu";
        rows.push([i + 1, h, low, rain[i], state].map(function (v) { return String(v).replace(".", ","); }).join(";"));
      });
      return rows.join("\n");
    })()
  }
];
