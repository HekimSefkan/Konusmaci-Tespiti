# Deneyler ve seçilen yapılandırma (Hafta 9)

Bu belge, varsayılan hattın neden **E4+E8+E7** olduğunu, sonuçları ve sınırlarını anlatır. Seçilen ayarlar `src/varsayilanlar.json` dosyasındaki `hat` bloğunda dondurulmuştur (tarih 2026-12-10); komut satırı ve web API varsayılan olarak bunu kullanır, eski davranış için `--e4` (API'de `KT_HAT=e4`) vardır. Ayarlar ve komutlar için bkz. [arayuz.md](arayuz.md) 3.7 ve 3.12, [api.md](api.md).

## Yapılandırmalar

| Ad | VAD eşiği | En kısa sessizlik | Küme destek sınırı (`min_destek_pencere`) | Sınır iyileştirme |
|---|---|---|---|---|
| **E4** (Hafta 4, eski hat) | 0,5 | 300 ms | 0 (kapalı) | kapalı |
| **E4+E8** | 0,4 | 300 ms | 4 | kapalı |
| **E4+E8+E7** (seçilen) | 0,4 | 300 ms | 4 | açık |

Hepsi ECAPA-TDNN + kosinüs uzaklıklı AHC kullanır; AHC eşiği (0,79346) Hafta 4'te eğitim yarısında ayarlanmıştır ve değişmedi. Seçim yalnızca ECAPA içindir; MFCC her zaman E4 davranışında kalır.

- **E8**: Silero VAD eşiği ve küme destek sınırı. Otomatik konuşmacı sayısı kipinde en çok `min_destek_pencere` pencereye dayanan küçük kümeler, en yakın ana kümenin merkezi AHC eşiği içindeyse o kümeye katılır (`kumeleme.kumele_destekli`).
- **E7**: ECAPA ile konuşmacı değişim sınırlarının iyileştirilmesi (`sinir.sinirlari_iyilestir`). Seçilebilir bir parametresi yoktur; sabitleri `src/sinir.py`'dedir.

## Veri ve yöntem

VoxConverse dev seti, `data/bolme/` listelerine göre eğitim yarısı (108 kayıt) ve değerlendirme yarısı (108 kayıt) olarak ikiye ayrılmıştır. E8 ızgarası **yalnızca eğitim yarısında** taranmıştır; değerlendirme yarısı raporlama içindir. VoxConverse **test seti**, `notebooks/test_degerlendirme.ipynb` ile E4 ve seçilen E4+E8+E7 ayarlarında bir kez çalıştırılmış, sonuçları aşağıda raporlanmıştır. DER ±0,25 sn collar ile (örtüşme dahil), değişim F1 ±0,5 sn toleransla ve mikro hesaplanır; JER kayıt ortalamasıdır.

Kaynak dosyalar (Drive, `Hafta9/deneyler/`): `e8_egitim.json` (eğitim yarısı ızgarası), `sonuclar.json` (değerlendirme yarısı sonuçları ve konuşmacı sayısı grupları).

## Değerlendirme yarısı sonuçları (108 kayıt)

| Yapılandırma | DER | JER | Değişim F1 |
|---|---|---|---|
| E4 | 0,0637 | 0,1071 | 0,636 |
| E4+E8 | 0,0547 | 0,1120 | 0,667 |
| **E4+E8+E7** | **0,0546** | 0,1106 | **0,684** |

E4'e göre DER %6,37'den %5,46'ya (−0,91 puan; göreli yaklaşık %14), değişim F1 0,636'dan 0,684'e çıkar. JER 0,1071'den 0,1106'ya hafifçe artar (aşağıya bakın). E7, E4+E8'e göre DER'i neredeyse değiştirmez (0,0547 → 0,0546); katkısı değişim F1 (0,667 → 0,684) ve JER'de (0,1120 → 0,1106) görünür.

### Konuşmacı sayısı gruplarına göre kırılım

Gruplar referanstaki konuşmacı sayısına göredir (`bolme.grup`): 1 konuşmacı (11 kayıt), 2 (22), 3–4 (29), 5+ (46). Her hücre DER / JER / değişim F1.

| Grup | E4 | E4+E8 | E4+E8+E7 |
|---|---|---|---|
| 1 | 0,0343 / 0,0173 / 0,000 | 0,0263 / 0,0123 / 0,000 | 0,0263 / 0,0123 / 0,000 |
| 2 | 0,0571 / 0,0927 / 0,606 | 0,0525 / 0,1063 / 0,608 | 0,0525 / 0,1055 / 0,640 |
| 3–4 | 0,0718 / 0,1382 / 0,645 | 0,0578 / 0,1313 / 0,665 | 0,0573 / 0,1286 / 0,687 |
| 5+ | 0,0651 / 0,1158 / 0,643 | 0,0567 / 0,1263 / 0,680 | 0,0566 / 0,1252 / 0,693 |

- DER her grupta düşer; en büyük iyileşme 3–4 konuşmacılı kayıtlarda (0,0718 → 0,0573).
- 1 konuşmacılı grupta referansta değişim noktası olmadığından değişim F1 0,000 çıkar; bu grupta F1 yorumlanmaz. Bu gruptaki kazanç DER ve JER'dendir (daha az sahte konuşmacı).
- E7'nin F1 kazancı 2, 3–4 ve 5+ gruplarının üçünde de görülür (örneğin 2 konuşmacıda 0,608 → 0,640).
- JER artışı 2 ve 5+ gruplarında (0,0927 → 0,1063 ve 0,1158 → 0,1263); 1 ve 3–4 gruplarında JER düşer.

## Seçim gerekçesi

1. **E8 parametreleri yalnızca eğitim yarısında seçildi.** `e8_egitim.json` eğitim yarısında (108 kayıt, hatasız) VAD eşiği × destek sınırı ızgarasını DER, eşitlikte JER ile sıralar. En iyisi `silero_esik=0,4`, `min_destek_pencere=4`, `min_sessizlik_ms=300`: eğitim DER'i 0,0610, JER 0,1283. Aynı ızgaradaki eski hat (0,5 / destek 0) eğitim yarısında DER 0,0669, JER 0,1236'dır. Eğitim yarısında DER 0,0059 düşer, JER 0,0047 artar; yani her iki yarıda da yön aynıdır (DER'de iyileşme, JER'de hafif artış).
2. **VAD eşiği 0,4, aynı destek sınırında (4) en iyisidir.** Eğitim yarısı DER / JER: 0,4 için 0,0610 / 0,1283, 0,5 için 0,0628 / 0,1322, 0,6 için 0,0623 / 0,1315. Eşik 0,4 hem DER'de hem JER'de önde.
3. **Destek sınırı arttıkça eğitim DER'i tutarlı düşer.** VAD 0,4'te destek 0, 1, 2, 3, 4 için DER sırasıyla 0,0656, 0,0651, 0,0636, 0,0621, 0,0610. 0,5 ve 0,6 eşiklerinde de aynı sıralama görülür.
4. **E7 parametresizdir ve değişim F1'ini artırır.** Değerlendirme yarısında E4+E8 → E4+E8+E7: DER aynı (0,0547 → 0,0546), JER 0,1120 → 0,1106, F1 0,667 → 0,684. Kötüleşen bir ölçüt yoktur; bu yüzden hatta eklenir.

> **Not (E7 kanıtı).** `e8_egitim.json` yalnızca E8 ızgarasını içerir; E7 için eğitim yarısı ölçümü bu dosyada yoktur. E7'nin eklenmesi kararı bu belgedeki değerlendirme yarısı karşılaştırmasına dayanır. E7 ayarlanabilir parametre taşımadığı için değerlendirme yarısına göre ayar yapılmış sayılmaz, ancak bu karşılaştırma yalnızca değerlendirme yarısındadır; test setinde E4 ile birlikte bağımsız olarak doğrulanacaktır.

## JER'deki küçük artışın nedeni

JER, E4'ün 0,1071'inden E4+E8'de 0,1120'ye (+0,0049), E4+E8+E7'de 0,1106'ya (+0,0035) çıkar. Neden **küçük küme birleştirmedir** (`min_destek_pencere=4`): E4'te 4 veya daha az pencereye dayanan kümeler çoğunlukla sahte konuşmacılardır ve DER'e karışıklık ve yanlış alarm olarak yansır; bunları ana kümeye katmak DER'i düşürür. JER ise **konuşmacı başına** hesaplanıp kayıt içinde ortalanır; kısa konuşan gerçek bir konuşmacı da birkaç pencerelik küme oluşturabilir ve birleştirmeyle başka bir konuşmacıya katıldığında kendi JER'i çok yükselir. Süre ağırlıklı DER bunu az, konuşmacı başına ortalanan JER çok cezalandırır. Eğitim yarısında da aynı yön görülür (JER 0,1236 → 0,1283; VAD 0,4'te destek 0–4 için JER 0,1203, 0,1212, 0,1246, 0,1292, 0,1283: genel olarak artar), yani artış tek bir yarıya özgü değildir. Artış 2 ve 5+ konuşmacılı gruplarda toplanır.

Not: Bu açıklama küme sayısı ve süre ağırlığı üzerinden yapılan bir yorumdur; kayıt/konuşmacı düzeyinde ayrıştırma (hangi küçük kümenin hangi gerçek konuşmacıya karşılık geldiği) yapılmadı.

## `min_destek_pencere=4` tarama sınırındadır

Izgara `min_destek_pencere` için 0–4 aralığını kapsar (`toplu.E8_MIN_DESTEK`) ve seçilen değer **bu aralığın üst ucundadır**. Eğitim DER'i 4'e kadar tutarlı olarak düşmeye devam ettiği için gerçek en iyi değer 4'ün ötesinde olabilir; 5, 6, 8 gibi değerler taranmadı. Bu nedenle 4, "bu ızgara içindeki en iyi" değerdir, "global en iyi" olduğu söylenemez. Aynı şekilde, bu çalıştırmanın `e8_egitim.json` dosyası yalnızca VAD eşiği 0,4, 0,5, 0,6 ve en kısa sessizlik 300 ms için 15 satır içerir: `silero_esik=0,4` taranan değerlerin alt ucundadır ve `min_sessizlik_ms` seçilmemiş, yalnızca 300'de ölçülmüştür (kodun varsayılan ızgarası 0,35 ve 200/500 ms de içerir; bu çalıştırmanın sonuç dosyasında yoktur).

Sonraki adım olarak ızgara **yalnızca eğitim yarısında** (`python -m src.toplu --e8-tara`, `--liste data/bolme/egitim.txt`) genişletilebilir (ör. destek 5–8, VAD eşiği 0,3–0,35); yeni değerler değerlendirme yarısındaki sonuca bakılarak seçilmemelidir. Destek sınırı büyüdükçe JER'in de genel olarak arttığı unutulmamalıdır (yukarıdaki bölüm); gerçek konuşmacıları birleştirme riski ilk eğitim yarısı DER'iyle ölçülmez.

## E5 neden deneysel kaldı

E5, ECAPA vektörlerine ek olarak MFCC özelliği ve eğitilmiş küçük bir MLP (`degisim_modeli.joblib`) ile değişim noktalarını tahmin eder; VAD bölgelerini bu noktalardan böler ve parçaları AHC ile kümeler (`degisim_modeli.e5_segmentleri`). Değerlendirme yarısında E4'ün gerisinde kalmıştır: E5 (eşik 0,70, Hafta 5) DER 0,0869, JER 0,1595, değişim F1 0,618 (`test_seti.E5_AYARLI_DEV`); aynı dönemde E4'ün DER'i 0,0613'tü (README "Sonuçlar"). Test setindeki Hafta 7 ölçümü de aynı sıralamayı verir (E4 DER %9,23, JER %17,93, F1 0,571; E5 %10,78, %21,84, 0,545). Bu belgedeki Hafta 9 değerleri (E4 DER 0,0637) kümeleme kodu değiştikten sonra aynı yarıda yeniden ölçülmüştür; Hafta 4'teki 0,0613'ten farkın nedeni burada araştırılmadı, ama üç Hafta 9 yapılandırması aynı kodla ölçüldüğü için birbirleriyle karşılaştırılabilir. Üstüne:

- Ayrı bir modelin eğitilmesini, saklanmasını ve her ortamda bulunmasını gerektirir (Drive'daki `.joblib`); kod yolu yalnızca toplu deney hattındadır, komut satırı ve API'de yoktur.
- Ek bir MFCC çıkarımı ister, hattı yavaşlatır ve bağımlılık ekler.
- Seçilen E4+E8+E7, E5'in Hafta 5 değerlendirme yarısı sonucunu her ölçütte geçer (DER 0,0546 / 0,0869, JER 0,1106 / 0,1595, F1 0,684 / 0,618); E5 ise E8/E7 ile birleştirilip denenmedi.

Bu yüzden E5 kodda deney olarak korunur (`python -m src.toplu --deney E5`), varsayılan hatta alınmaz ve bu final değerlendirmede çalıştırılmaz.

## Test seti sonuçları (Hafta 9)

232 test kaydında her yapılandırma bir kez çalıştırılmıştır. Ayarlar dev eğitim yarısında seçilmiş; test sonuçlarına göre değiştirilmemiştir.

| Yapılandırma | Dev DER | Dev JER | Dev F1 | Test DER | Test JER | Test F1 |
|---|---:|---:|---:|---:|---:|---:|
| E4 | 0,0637 | 0,1071 | 0,636 | 0,0923 | 0,1793 | 0,571 |
| E4+E8+E7 | 0,0546 | 0,1106 | 0,684 | 0,0864 | 0,1952 | 0,592 |

Testte E4+E8+E7, E4'e göre DER ve değişim F1'de iyileşir; JER artar. Küçük konuşmacı kümelerinin birleştirilmesi az konuşan gerçek kişileri etkileyebildiğinden JER'de kayıp, DER ve F1'de kazanç görülür.

### Konuşmacı sayısına göre test DER'i

| Referans konuşmacı sayısı | Kayıt sayısı | E4 | E4+E8+E7 |
|---|---:|---:|---:|
| 1 kişi | 15 | 0,041 | 0,036 |
| 2 kişi | 31 | 0,100 | 0,090 |
| 3–4 kişi | 40 | 0,093 | 0,088 |
| 5+ kişi | 146 | 0,094 | 0,088 |

En kötü kayıt `vylyk`'tir (DER yaklaşık 1, iki ayarda da). VAD konuşmayı yakalayamadığı için bu kayıt, VAD'nin konuşmayı kaçırabildiği bir sınırlılığı gösterir.

## Uzun kayıt ölçümü (Colab T4)

Ölçümler birleştirilmiş dev kayıtlarında alınmıştır.

| Kayıt süresi | İşlem süresi | DER | Tepe RAM |
|---|---:|---:|---:|
| 30 dk | 25 sn | 0,118 | 3,0 GB |
| 60 dk | 64 sn | 0,156 | 3,6 GB |
| 120 dk | 157 sn | 0,173 | 5,0 GB |

Uzun kayıtlar birden çok kaydın birleşimi olduğundan konuşmacı sayısı arttıkça DER yükselir. 30 dk kayıtta iki aşamalı kümeleme DER'i 0,118'den 0,149'a çıkarır; bu, hız ve bellek tasarrufu karşılığında doğruluk kaybıdır. 120 dk ölçümü HekimSefkan/Konusmaci-Tespiti#33 düzeltmesinden önce alınmıştır; düzeltme sonrasında 2 saatlik kayıt bellek sınırına takılmadan çalışır.
