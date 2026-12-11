# Web API Sözleşmesi (FastAPI)

Yeni web arayüzü (`web/`) bu API'yi kullanır. İstemci tipleri `web/src/api/sozlesme.ts`'dedir ve bu belgeyle birebir aynıdır; sunucu modelleri
`src/api/modeller.py` (Pydantic v2). Değişiklik önce bu belgede ve iki tip dosyasında birlikte yapılır. Python hat sözleşmesi: [arayuz.md](arayuz.md).

## 1. Çalıştırma

```text
python app.py --web [--host 127.0.0.1] [--port 7860]
```

| Yol | İçerik |
|---|---|
| `/api/*` | Bu belgedeki uç noktalar |
| `/klasik` | Mevcut Gradio arayüzü (kendi hesap girişiyle; `KT_DEMO_SIFRE` yalnızca `/api`'yi korur) |
| `/` ve diğer GET yolları | `web/dist` varsa SPA (dosya varsa dosya, yoksa `index.html`); yoksa kısa bir bilgi sayfası |

`--web`, `--share` ve `--google-auth` ile birlikte kullanılamaz. `--web` verilmezse `app.py` eski davranışıyla aynen çalışır.
Geliştirmede Vite `/api` isteklerini `http://127.0.0.1:7860`'a yönlendirir (`web/vite.config.ts`).

### Ortam değişkenleri

| Değişken | Etki |
|---|---|
| `KT_DEMO_SIFRE` | Tanımlıysa `giris` ve `saglik` dışındaki tüm `/api/*` çerezli oturum ister. Yoksa kilit kapalıdır. |
| `KT_MAKS_YUKLEME_MB` | Yükleme sınırı, MB (varsayılan 500). Aşılırsa `413 DOSYA_COK_BUYUK`. |
| `KT_CORS_KAYNAKLAR` | Virgülle ayrılmış izinli adresler (ör. `http://localhost:5173`). Yoksa CORS kapalıdır. `*` kabul edilmez. |
| `KT_ORNEK_DIZIN` | Örnek seslerin klasörü (bkz. 3.2). Yoksa örnek listesi boştur. |
| `KT_MAKS_ANALIZ` | Bellekte tutulan en çok analiz sayısı (varsayılan 20); fazlası (en eski biten) atılır, klasörü silinir. |
| `KT_MODEL_ONBELLEK` | ECAPA model klasörü (mevcut davranış, `oznitelik.ecapa_modeli`). |
| `KT_HAT` | Boş (varsayılan) ise hat, `src/varsayilanlar.json`'daki seçilen **E4+E8+E7** yapılandırmasıyla çalışır (VAD eşiği 0,4, küme destek sınırı 4, sınır iyileştirme; `/yeniden` de aynısını kullanır). `e4` eski E4 davranışını verir (VAD eşiği 0,5, birleştirme ve sınır iyileştirme kapalı). Seçim yalnızca ECAPA içindir; MFCC her zaman E4 davranışındadır. Ayrıntı: `docs/deneyler.md`. |
| `KT_SINIR_IYILESTIRME` | `0`/`1`: yalnızca sınır iyileştirmeyi (E7) kapatır/açar; boşsa `KT_HAT` profilindeki değer geçerlidir. |

## 2. Genel kurallar

- JSON alan adları Türkçe ve `snake_case`, zamanlar **saniye** (float).
- **Hata biçimi** (her başarısız yanıt): `{"hata": {"kod": "BULUNAMADI", "mesaj": "…"}}`. `kod` makinece, `mesaj` kullanıcıya gösterilebilir Türkçe metindir.
- **Demo kilidi:** `POST /api/giris` doğruysa `kt_oturum` adlı `HttpOnly; SameSite=Lax` çerez (HTTPS arkasında `Secure`, 12 saat) bırakır. Kilitliyken çerezsiz istek
  `401 YETKISIZ` alır. SSE (`EventSource`) aynı kaynakta çerezi kendiliğinden gönderir. Aynı istemciden 5 hatalı şifreden sonra giriş 60 sn kapanır (`429 DENEME_COK`);
  tünel arkasında tüm istemciler aynı adresten göründüğü için bu sınır ortaktır.
- **Kimlik (`id`):** 32 karakterlik küçük onaltılık dize (`[0-9a-f]{32}`); başka biçim `404 BULUNAMADI`.
- **Yol güvenliği:** API sunucudaki hiçbir yolu kabul etmez; yalnızca yükleme, `ornek_kimlik` veya güvenli ses bağlantısı vardır. Yüklenen dosyanın adı yola girmez
  (yalnızca son bileşen, `dosya_adi` alanında gösterilir; diskte güvenli ad kullanılır).
- Sunucu açılırken Silero VAD ve ECAPA arka planda yüklenip 1 sn'lik sessizlikle ısıtılır; `saglik.hazir` bunu gösterir.

## 3. Uç noktalar

### 3.1 Giriş ve sağlık

| İstek | Yanıt |
|---|---|
| `POST /api/giris` `{"sifre": "…"}` | `200 {"tamam": true}` + çerez. Yanlış şifre `401 HATALI_SIFRE`. Kilit kapalıysa her zaman `200` (çerez yok). |
| `GET /api/saglik` | `{"hazir": bool, "cihaz": "gpu"\|"cpu"\|"belirleniyor", "gpu_adi": str\|null, "sira": int}`. `sira` = bekleyen + çalışan iş sayısı. Kilitliyken de açıktır. |

### 3.2 Örnek sesler

`GET /api/ornekler` → `[{"kimlik": str, "ad": str, "sure_sn": float, "referansli": bool}]`; `KT_ORNEK_DIZIN` yoksa `[]`.

- Klasör (alt klasörsüz) taranır; yalnızca `.wav`, `.flac`, `.mp3` dosyaları ve adı `[A-Za-z0-9_.-]+` desenine uyanlar listelenir. `kimlik` uzantısız addır, `ad` dosya adıdır.
  Aynı adlı birden çok dosyada öncelik wav > flac > mp3. Süresi okunamayan (bozuk) dosyalar listelenmez; klasör dışına çıkan sembolik bağlantılar yok sayılır.
- `referansli`: aynı adla `data/sample/<kimlik>.rttm` varsa (ve okunabiliyorsa) `true`. O örnekle başlatılan analizde bu RTTM referans olarak otomatik kullanılır
  (`teknik.referans` ve `teknik.metrikler` dolar); ayrıca bir `referans` yüklenirse o geçerlidir.

### 3.3 Analiz başlatma

`POST /api/analizler` (`multipart/form-data`) → `202 {"id": str, "sira": int}`

| Alan | Zorunlu | Açıklama |
|---|---|---|
| `dosya` | **`dosya`, `ornek_kimlik` ve `baglanti` alanlarından tam olarak biri** | Ses dosyası (WAV, MP3, FLAC; en çok 1800 sn, en çok `KT_MAKS_YUKLEME_MB`) |
| `ornek_kimlik` | (aynısı) | `GET /api/ornekler` listesindeki `kimlik`. Desen `[A-Za-z0-9_.-]+` ve `KT_ORNEK_DIZIN`'de gerçekten var olan bir dosyanın uzantısız adı olmalıdır; yol bileşeni asla kabul edilmez (`ORNEK_GECERSIZ`/`ORNEK_YOK`). Örnek, analiz klasörüne kopyalanır. |
| `baglanti` | (aynısı) | HTTPS doğrudan ses dosyası bağlantısı veya `drive.google.com` paylaşım bağlantısı. Drive dosyası herkese açık olmalıdır; onay sayfası desteklenir. YouTube ve doğrudan ses dosyası olmayan bağlantılar desteklenmez. Yönlendirmeler de HTTPS ve genel IP gerektirir (en çok 5); özel/yerel IP'ler reddedilir. İndirme 60 sn zaman aşımına ve `KT_MAKS_YUKLEME_MB` sınırına tabidir. |
| `konusmaci_sayisi` | hayır | Pozitif tam sayı; boş veya `0` = otomatik |
| `esik` | hayır | AHC kosinüs mesafesi eşiği (≥ 0); boş veya `0` = yöntemin ayarlanmış eşiği (`src/varsayilanlar.json`). `konusmaci_sayisi` verilirse eşik kullanılmaz |
| `referans` | hayır | Referans RTTM dosyası (en çok 5 MB); doğruluk ölçüleri için |

Birden fazla girdi gönderilirse `400 DOSYA_VE_ORNEK`, hiçbiri gönderilmezse `400 DOSYA_EKSIK`. `baglanti` indirilince yüklenen sesle aynı biçim, içerik ve 1800 sn süre doğrulamasından geçer. Yöntem her zaman ECAPA'dır.
`sira` = önünüzdeki iş sayısı (çalışan dahil); `0` hemen başlar. Analizler **tek çalışanlı kuyrukta** sırayla işlenir (tek GPU).

### 3.4 Olay akışı (SSE)

`GET /api/analizler/{id}/olaylar` (`text/event-stream`). Olay günlüğü kayıtta tutulur: geç bağlanan istemci olayları baştan alır; `tamam` veya `hata` son olaydır ve akış kapanır.
15 sn olay yoksa `: kalp atışı` yorum satırı gönderilir.

| Olay | Veri | Ne zaman |
|---|---|---|
| `sira` | `{"konum": int}` | Kuyruğa girişte ve önünüzdeki iş azaldıkça; `konum` önünüzdeki iş sayısıdır |
| `asama` | `{"ad": "hazirlik"\|"okuma"\|"vad"\|"oznitelik"\|"kumeleme", "oran": 0-1, "metin": str, "vad_bolgeleri"?: [[bas, bit], …]}` | İş çalışırken |
| `tamam` | `{"id": str}` | Sonuç hazır (`GET /api/analizler/{id}`) |
| `hata` | `{"mesaj": str}` | Analiz başarısız (bozuk dosya, süre sınırı, model yüklenemedi, …) |

**Aşama sırası:** `[hazirlik]` → `okuma` → `vad` → `oznitelik` → `kumeleme`.

- `hazirlik` **yalnızca** iş başladığında modeller henüz hazır değilse ve **işin en başında bir kez** gönderilir (`{"ad":"hazirlik","oran":0.0,"metin":"Modeller hazırlanıyor"}`);
  ısınma bitince `okuma`ya geçilir. Modeller hazırsa hiç gönderilmez. Isınma başarısızsa `hata` olayı gelir.
- `oran` her aşamada artar, aşama bitince `1.0` olur. `vad` aşaması bitince (`oran: 1`) `vad_bolgeleri` de gelir.
- `oznitelik` ECAPA pencerelerini 64'lük dilimlerle işler ve her dilimden sonra bildirir.
- **Sonuç hazırlama** (dalga zarfı, PCA, benzerlik, metrikler) ayrı bir aşama değildir: `kumeleme` aşamasının sonunda `oran` `0.9` → `1.0` arasında
  `"Sonuç hazırlanıyor"` metniyle bildirilir. Kümelemenin kendisi `0.0`–`0.9` aralığını kullanır.

### 3.5 Sonuç

`GET /api/analizler/{id}` → `Sonuc` (`409 HENUZ_HAZIR` bitmemişse, `422 ANALIZ_HATASI` başarısızsa).

```jsonc
{
  "id": "…", "dosya_adi": "toplanti.wav", "sure_sn": 90.0, "islem_sn": 12.3,
  "ozet": {"cumle": "…", "konusmaci_sayisi": 2, "degisim_sayisi": 5},
  "konusmacilar": [{"kod": "spk00", "ad": "Konuşmacı 1", "renk": "#1f77b4", "toplam_sn": 52.1, "pay": 0.6, "en_uzun": [10.0, 22.5]}],
  "segmentler": [{"bas": 0.0, "bit": 4.2, "kod": "spk00"}],
  "degisimler": [{"zaman": 4.2, "onceki": "spk00", "sonraki": "spk01"}],
  "dalga": {"noktalar": [[-0.3, 0.4]], "adim_sn": 0.045},
  "teknik": {
    "yontem": "ecapa", "esik": 0.79346, "cihaz": "gpu",
    "asama_sureleri": {"okuma": 0.1, "vad": 0.4, "oznitelik": 8.0, "kumeleme": 0.01},
    "vad_bolgeleri": [[0.0, 4.2]],
    "benzerlik": {"kodlar": ["spk00", "spk01"], "matris": [[1.0, 0.12], [0.12, 1.0]]},
    "gomme_haritasi": [{"x": 0.3, "y": -0.8, "kod": "spk00", "bas": 0.0, "bit": 1.5}],
    "metrikler": null,      // referans varsa {"der","jer","f1","kacirilan","yanlis_alarm","karisiklik"}
    "referans": null,       // referans varsa [{"bas","bit","kod"}]
    "rttm": "SPEAKER toplanti 1 0.000 4.200 <NA> <NA> spk00 <NA> <NA>\n…"
  }
}
```

- `konusmacilar` toplam konuşma süresine göre azalan; `ad` varsayılan olarak "Konuşmacı 1, 2, …" (en çok konuşandan), `PATCH …/adlar` ile değişir. `renk` `gorsel.renk_haritasi` ile
  (zaman çizelgesiyle aynı palet). `pay` = konuşmacının toplam konuşmaya oranı (0-1, toplamı 1).
- `dalga`: hattın normalize ettiği (16 kHz, RMS ≈ −20 dBFS) sesten ~2000 kutuluk (min, max) zarfı; kısa sesde kutu sayısı örnek sayısına iner. `adim_sn` = kutu başına süre.
- `gomme_haritasi`: pencere gömmelerinin (L2 normalize) numpy ile PCA'sı, ilk iki bileşen, `x` ve `y` ±1'e ölçeklenmiş; en çok 1500 nokta (eşit aralıklı örnekleme);
  `kod` pencere ortasını içeren segmentin konuşmacısı. Kısa/sessiz kayıtta `[]`.
- `benzerlik`: konuşmacı başına ortalama gömmeden kosinüs benzerliği. Tek konuşmacıda `{"kodlar":["spk00"],"matris":[[1]]}`, konuşma yoksa boş listeler.
- `metrikler`: yalnızca referans varsa; `der`, `jer`, `f1` oran (0-1), `kacirilan`, `yanlis_alarm`, `karisiklik` **saniye** (collar 0,5 sn, değişim toleransı 0,5 sn).
  Referansta konuşma yoksa DER/JER tanımsız olduğundan `null`.
- `esik`: kullanılan eşik; `konusmaci_sayisi` verildiyse eşik kullanılmadığından yöntemin varsayılanı gösterilir.
- `teknik.rttm`: ham konuşmacı kodlarıyla RTTM metni (dosya kimliği = uzantısız, güvenli ses adı).

### 3.6 Ses

`GET /api/analizler/{id}/ses` — yüklenen (veya kopyalanan örnek) özgün dosya; `Range` desteklenir (`206 Partial Content`, `Content-Range`; geçersiz aralık `416`),
`Accept-Ranges: bytes`. `Content-Type`: `audio/wav`, `audio/mpeg` veya `audio/flac`.

### 3.7 Yeniden kümeleme

`POST /api/analizler/{id}/yeniden` `{"konusmaci_sayisi": int|null, "esik": float|null}` → güncel `Sonuc`.

Yalnızca **kümelemeyi** çalıştırır (genelde 1 sn altı); ses okuma, VAD ve ECAPA tekrarlanmaz. Ara sonuçlar (ses, bölgeler, pencereler, gömmeler) dosyanın SHA-256'sı ve yöntemle
anahtarlanan önbellekte durur: en çok 4 kayıt ve 1,5 GB, en az kullanılan atılır, thread-safe. Alanlar önceki isteklerle birleşmez: boş/`0` = otomatik (varsayılan eşik).
Önbellekten atılmışsa `409 ONBELLEK_YOK` (sesi yeniden yükleyin); analiz bitmemişse `409 HENUZ_HAZIR`. Yeni kümelemede konuşmacı kodları değişebileceğinden özel adlar sıfırlanır.

### 3.8 Konuşmacı adları

`PATCH /api/analizler/{id}/adlar` `{"spk00": "Ayşe", …}` → güncel `Sonuc`. Adlar kırpılır (boşluklar sadeleşir, en çok 40 karakter); boş ad özel adı kaldırır;
bilinmeyen kodlar yok sayılır; metin olmayan değer `422`. Ad `konusmacilar[].ad` ve `ozet.cumle`'ye yansır; aynı ad iki konuşmacıya verilirse ikinciye ` [spkNN]` eklenir.

### 3.9 Dışa aktarma

`GET /api/analizler/{id}/disari?bicim=rttm|csv|json` (varsayılan `rttm`; başka değer `400 GECERSIZ_BICIM`), `Content-Disposition: attachment`.

- `rttm`: konuşmacı alanı özel ad (boşluklar `_`) veya kod.
- `csv`: UTF-8 BOM'lu; sütunlar `baslangic,bitis,sure,konusmaci_kod,konusmaci_ad`.
- `json`: `Sonuc`.

## 4. Hata kodları

| HTTP | `kod` | Anlamı |
|---|---|---|
| 400 | `DOSYA_EKSIK`, `DOSYA_VE_ORNEK` | `dosya` / `ornek_kimlik` / `baglanti` alanlarından tam olarak biri gerekli |
| 400 | `BAGLANTI_GECERSIZ` | HTTPS olmayan, özel IP'ye giden veya doğrudan ses dosyası sunmayan bağlantı |
| 403 | `DRIVE_ERISIM_YOK` | Google Drive dosyası herkese açık değil |
| 413 | `BAGLANTI_COK_BUYUK` | Bağlantıdan indirilen dosya `KT_MAKS_YUKLEME_MB` sınırını aşıyor |
| 502 | `BAGLANTI_ERISILEMEDI` | Bağlantı sunucusuna erişilemedi veya sunucu dosyayı sunamadı |
| 400 | `ORNEK_GECERSIZ` | `ornek_kimlik` desene uymuyor (yol bileşeni, boş, …) |
| 400 | `DESTEKLENMEYEN_BICIM`, `DOSYA_BOS` | Uzantı wav/mp3/flac değil; dosya boş |
| 400 | `GECERSIZ_PARAMETRE`, `REFERANS_BOZUK`, `GECERSIZ_BICIM` | Sayı alanları, referans RTTM, `bicim` |
| 401 | `YETKISIZ`, `HATALI_SIFRE` | Giriş gerekli; şifre yanlış |
| 404 | `BULUNAMADI`, `ORNEK_YOK` | Kayıt/yol yok; örnek klasörde yok |
| 405 | `YONTEM_YOK` | Bu adreste bu HTTP yöntemi yok |
| 409 | `HENUZ_HAZIR`, `ONBELLEK_YOK` | Analiz bitmedi; ara sonuçlar bellekten atıldı |
| 413 | `DOSYA_COK_BUYUK` | Dosya yükleme sınırı aşıldı (gövde akarken kesilir) |
| 422 | `GECERSIZ_ISTEK`, `ANALIZ_HATASI` | İstek gövdesi geçersiz; analiz başarısız (`mesaj`'da neden) |
| 429 | `DENEME_COK` | Çok fazla hatalı şifre denemesi |
| 500 | `SUNUCU_HATASI` | Beklenmeyen hata |

## 5. Python tarafı

- `src/main.py` → `_hat_ayrintili(..., ilerleme=None)`: `ilerleme(ad, oran, metin, **ek)` (`ad` ∈ okuma, vad, oznitelik, kumeleme; VAD bitince `ek = {"bolgeler": [...]}`).
  Açık `hat_ayrintili` imzası değişmedi; ayrıntı [arayuz.md](arayuz.md) 3.7.
- `src/onbellek.py`: `HatOnbellegi` (LRU, 4 kayıt, 1,5 GB, thread-safe), `dosya_sha256`, `anahtar`.
- `src/api/`: `modeller.py` (Pydantic), `sonuc.py` (dalga, PCA, sonuç ve dışa aktarma), `kuyruk.py` (kayıt + tek çalışan), `isleyici.py` (hat, ısınma, `/yeniden`),
  `ornekler.py`, `guvenlik.py`, `uygulama.py` (`create_app`), `web.py` (`birlesik_uygulama`: SPA + `/klasik`).
- Testler (`tests/test_api*.py`, `test_onbellek.py`, `test_main_ilerleme.py`, `test_app_web.py`, `test_web_defter.py`) sahte hatla, model indirmeden ve internetsiz çalışır.
- Colab: `notebooks/web_demo.ipynb` (GPU kontrolü, kurulum, `KT_DEMO_SIFRE` Gizli Anahtarlar'dan, `cloudflared` tüneli).
