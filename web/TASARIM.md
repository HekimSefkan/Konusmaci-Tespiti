# Tasarım Yönü — Ses Stüdyosu (`web/`)

Bu belge, Konuşmacı Tespiti web arayüzünün görsel dilini, renk sistemini, hareket ilkelerini ve erişilebilirlik kurallarını tanımlar. Arayüz beylik bir SaaS şablonu değil; hassas ölçüm yapan, dingin ama canlı bir **ses stüdyosu** hissi verir.

---

## 1. Kimlik ve Atmosfer

- **Koyu tema öncelikli (varsayılan), açık tema tam destekli:**
  - **Koyu tema ("Gece Stüdyosu"):** Derin lacivert-mürekkep zemin (`#060913` / `#0A1020`) üzerinde çok yavaş nefes alan aurora/ışık bulutu katmanı.
  - **Açık tema ("Gün Işığı Stüdyosu"):** Soğuk stüdyo kaymaktaş zemin (`#F3F6FB`) üzerinde yumuşak puslu ışık hareleri; parlama değil net okunurluk.
- **Buzlu cam yüzeyler:** Kartlar ve denetim panelleri yarı saydam arka plan + `backdrop-filter: blur(18px)` ve üst kenarda 1 px ince parlak kenarlık (specular highlight) kullanır.
- **Tipografi (kendi sunucumuzdan `@fontsource`):**
  - Ana yazı tipi: **Inter** (`@fontsource/inter`, ağırlıklar 400, 500, 600, 700).
  - Sayısal/teknik vurgu: **JetBrains Mono** (`@fontsource/jetbrains-mono`) veya `Inter` içinde `font-variant-numeric: tabular-nums`.
  - Büyük başlıklar sıkı satır ve harf aralığına sahiptir (`tracking: -0.03em`, `line-height: 1.08`).
  - Tüm süre, oran, sıra numarası, yüzde ve metrik değerleri **`tabular-nums`** ile hizalanır; sayılar değişirken düzen titreşmez.

---

## 2. Konuşmacı Renk Paleti (10 Renk, Renk Körlüğüne Uygun)

Aynı konuşmacı (`spk00` – `spk09`) her ekranda, dalga şeridinde, zaman çizelgesinde ve rozette **aynı kimlik rengini** taşır. Palet, Okabe–Ito ve Paul Tol erişilebilir paletlerinden esinlenerek döteranomali, protanomali ve tritanomali koşullarında ayırt edilebilir biçimde seçilmiştir ve hem koyu (`#0B1120`) hem açık (`#FFFFFF` / `#F3F6FB`) kart yüzeylerinde WCAG AA okunabilirliğini korur:

| Kod | Kimlik | Koyu Tema Vurgusu | Açık Tema Vurgusu | Çizelge Dolgu (Ortak Çekirdek) |
|---|---|---|---|---|
| `spk00` | Kobalt Mavi | `#5CA8FF` | `#1D5FD6` | `#3B82F6` |
| `spk01` | Kehribar Turuncu | `#FF9E44` | `#B84D00` | `#EA6D1A` |
| `spk02` | Zümrüt Turkuaz | `#2DD4BF` | `#0A7B6C` | `#14B8A6` |
| `spk03` | Mercan Gül | `#FB7185` | `#BE185D` | `#E11D48` |
| `spk04` | Eflatun Orkide | `#C084FC` | `#7E22CE` | `#9333EA` |
| `spk05` | Camgöbeği Gökyüzü | `#38BDF8` | `#0369A1` | `#0EA5E9` |
| `spk06` | Altın Hardal | `#FACC15` | `#926200` | `#D99B06` |
| `spk07` | Fıstık Adaçayı | `#84CC16` | `#3F7000` | `#65A30D` |
| `spk08` | Fuşya Şarap | `#F472B6` | `#A21CAF` | `#DB2777` |
| `spk09` | Çivit İndigo | `#818CF8` | `#4338CA` | `#6366F1` |

> 10'dan fazla konuşmacı gelirse indeks modülo 10 ile döner ve ikincil desen/etiket ile ayırt edilir.

---

## 3. İmza Animasyonları (Anlam Taşıyan Hareket)

Hiçbir hareket süs için konmaz; her biri sistemin ne yaptığını anlatır:

1. **Giriş Dalga Ayrışması (Hero Canvas):** Karşılama ekranının arkasında tek bir gri ham ses dalgası akış hâlinde gelir, merkez bölgeden geçerken konuşma duraklamalarında ayrışıp çok renkli konuşmacı şeritlerine dönüşür. Ürün fikrini tek bakışta açıklar.
2. **Yumuşak Yay Fiziği (`spring`):** Mekanik `linear`/`ease` yerine `motion` kütüphanesinde düşük-orta sönümlü yaylar kullanılır (`stiffness: 260, damping: 24, mass: 0.9`).
3. **Sıralı Kart Gelişi:** Kartlar ve işlem adımları küçük gecikmelerle (`stagger: 60ms`) sahneye oturur.
4. **Sayarak Gelen Sayılar:** Süre, ilerleme yüzdesi ve sayım değerleri hedef değere akıcı biçimde sayar.
5. **Mıknatıslı Bırakma Alanı:** Ses dosyası sürüklenip bırakma alanına yaklaşınca kenarlık parlaklığı ve ölçeği yumuşak biçimde büyür.
6. **Canlı İşlem Hattı Darbesi:** Dört düğüm arasında (`Ses okunuyor` → `Konuşma bölgeleri` → `Ses izleri` → `Konuşmacılar gruplanıyor`) akan ışık darbesi; aktif düğüm nabız gibi parlar, tamamlanan düğüm onay işaretine dönüşür, konuşma bölgeleri bulunduğunda anında dalga üzerine boyanır.

---

## 4. Performans ve Erişilebilirlik Kuralları

- **60 fps kuralı:** Sürekli animasyonlar yalnızca `transform`, `opacity` veya `<canvas>` üzerinde çizilir; layout tetikleyen özellikler (`width`, `top`, `left`, `box-shadow` animasyonu) kullanılmaz.
- **Çok noktalı çizimler `<canvas>` ile:** 2000 noktalı ses dalgaları ve arka plan/hero dalgası DOM SVG düğümleri yerine HiDPI (`devicePixelRatio`) ölçekli `<canvas>` ile çizilir.
- **`prefers-reduced-motion`:** İşletim sistemi veya tarayıcı azaltılmış hareket istiyorsa aurora kayması, hero dalga akışı, yay zıplamaları ve nabız animasyonları durdurulur; statik, yüksek netlikte bir görünüm sunulur (`MotionConfig reducedMotion="user"` + `usePrefersReducedMotion` kancası).
- **Ses kendiliğinden çalmaz:** Sayfa açıldığında veya analiz bittiğinde otomatik ses oynatımı yapılmaz; oynatma yalnızca kullanıcının açık tıklamasıyla başlar.
- **Odak halkaları görünür:** Klavye ile gezinmede (`:focus-visible`) 2 px yüksek karşıtlıklı odak halkası her etkileşimli öğede görünür.
- **WCAG AA karşıtlık:** Metin/zemin oranı normal metin için en az `4.5:1`, büyük metin ve arayüz sınırları için en az `3:1` tutulur.
- **Taşma yok:** 390 px mobilden 1440 px masaüstüne kadar yatay kaydırma (`overflow-x`) ve öğe çakışması oluşmaz.

## 5. Sonuç Ekranı (İlk Katman)

Sonuç ekranı teknik terim içermez ve kaydırmadan üç soruyu yanıtlar: **kaç kişi, kim ne kadar konuştu, konuşma nasıl aktı**. Yarım yamalak bir panel değil, kayıt çalarken "canlanan" bir sahnedir.

- **Açılış sahnesi:** İlerleme ekranından yumuşak geçişle gelinir. Özet cümlesi büyük puntoyla kelime kelime belirir; cümledeki sayılar `SayarakSayi` ile sayarak yükselir. Altında kayıt süresi, konuşmacı değişimi ve işlem süresi yer alır.
- **Renkli dalga (wavesurfer + Regions + Minimap):** Gri dalga soldan sağa konuşmacı renklerine boyanır. Renk, nötr çubukların üstüne karışım kipiyle (koyu temada `multiply`, açıkta `screen`) binen bölgelerden gelir; zemin bu kipe uygun uç değere (neredeyse siyah/beyaz) çekilir. Dalga, API'nin `dalga.noktalar` verisinden çizilir (ses çözümlenmez), bu yüzden 30 dakikalık kayıt anında açılır. Değişim noktaları küçük parlak iğnelerdir; üzerine gelince "02:14 — Konuşmacı 1 → Konuşmacı 2" gösterilir ve sık iğneler yakınlaştırmaya göre seyreltilir. 3 dakikadan uzun kayıtlarda (ve yakınlaştırınca) minimap görünür.
- **Konuşmacı küreleri:** Her küre kendi renginde, yavaşça "nefes alır". Altında ad, toplam süre ve animasyonla çizilen pay halkası vardır. Kayıt çalarken konuşan kişinin küresi AnalyserNode ses şiddetiyle büyür ve parlar, diğerleri sönükleşir. "Sesini dinle" o kişinin en uzun konuşmasını çalar.
- **Oynatıcı:** Büyük oynat düğmesinin çevresinde konuşan kişinin renginde dairesel frekans çubukları çizilir. Hız seçimi 0,75×–2×; Boşluk tuşu oynatıp duraklatır.
- **Konuşma akışı:** Sohbet balonları (renk, ad, başlangıç, süre). Balona tıklayınca o andan çalar; çalan balon vurgulanır ve akış kendiliğinden kayar (kullanıcı kaydırınca 4 sn duraklar, "Oynatılana dön" çıkar). Liste sanaldır: sabit satır yüksekliği, yalnızca görünen satırlar DOM'dadır.
- **Alt bölüm:** "Etiketler kişinin kimliği değildir; sistem benzer sesleri gruplar." notu, "Ayrıntıları göster" ve "Teknik görünüm" katlanır alanları (`#ayrintilar-alani`, `#teknik-alani`; içerikleri sonraki katmanda) ve İndir menüsü (RTTM, CSV, JSON).
- **Performans:** Tek bir paylaşımlı `requestAnimationFrame` döngüsü (`SesMotoru`) yalnızca ses çalarken çalışır; küreler, görselleştirici ve balon dolgusu bu kareye abone olur, React kare başına yeniden çizilmez. Animasyonlar yalnızca `transform`/`opacity`/canvas kullanır.
- **Hareket azaltma:** Nefes, sayma, boyama animasyonu, genlik ölçekleme ve nabız kapanır; aktif konuşmacı yine renkle ve vurguyla belli olur.
