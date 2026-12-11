# Ses Kayıtlarında Konuşmacı Değişimlerinin Tespiti (Speaker Diarization)

## Proje Hakkında
Bu proje, Fırat Üniversitesi Bilgisayar Mühendisliği Tasarım Dersi kapsamında **Grup 68** tarafından geliştirilmektedir. Projenin temel amacı; çoklu konuşmacı içeren ses kayıtlarını analiz ederek, "Kim, ne zaman konuştu?" sorusuna yanıt verebilen (Speaker Diarization) otomatik bir makine öğrenmesi sistemi tasarlamaktır. 

Sistem sesi 16 kHz mono'ya çevirir, Silero VAD ile konuşma bölgelerini bulur, 1,5 sn'lik pencerelerden (0,75 sn kayma) MFCC (26 boyut) veya ECAPA-TDNN (192 boyut) öznitelikleri çıkarır ve bunları kosinüs uzaklıklı AHC ile kümeler. Varsayılan yapılandırma **E4+E8+E7**'dir: ECAPA + ayarlanmış VAD + küçük kümeleri birleştirme + sınır iyileştirme. Deneysel E5 yönteminde küçük bir MLP değişim noktalarını tahmin eder; yalnızca toplu deney hattında kullanılır. Sonuç RTTM, CSV veya JSON olarak yazılır.

Sistem tarayıcıdan, modern bir web arayüzüyle kullanılır: dosya yükleme, hazır örnekler veya Google Drive / HTTPS bağlantısı; canlı ilerleme; renkli dalga, konuşmacı küreleri ve konuşma akışı; isteyene ayrıntılar ve teknik görünüm; tarayıcıda saklanan analiz geçmişi. Güncel sürüm: [v1.0](https://github.com/HekimSefkan/Konusmaci-Tespiti/releases/tag/v1.0).

| Karşılama | Sonuç |
|---|---|
| ![Karşılama ekranı](docs/ekran/karsilama.png) | ![Sonuç ekranı](docs/ekran/sonuc.png) |
| **Teknik görünüm** | **Analiz geçmişi** |
| ![Teknik görünüm](docs/ekran/teknik.png) | ![Analiz geçmişi](docs/ekran/gecmis.png) |

Sonuç ve teknik görünüm görüntüleri Colab T4 GPU'da gerçek modellerle alındı (Drive bağlantısından açılan 4 konuşmacılı örnek, 78 sn ses, 1,5 sn işlem).

## Takım Üyeleri
* **Hekim Sefkan Elik**: Veri ve Test
* **Abdullah Şeyh Hilal**: Ön İşleme, VAD, Öznitelik ve Ortam
* **Cevat Can Aygüler**: Kümeleme, Çıktı ve Entegrasyon

## Kullanılan Teknolojiler
* **Programlama dili:** Python
* **Ses ve öznitelik:** soundfile, librosa, torchaudio, Silero VAD, SpeechBrain (ECAPA-TDNN)
* **Kümeleme ve öğrenme:** scikit-learn, SciPy, PyTorch
* **Değerlendirme:** pyannote.metrics (DER, JER) ve kendi değişim F1 ölçümümüz
* **Web arayüzü:** React + TypeScript (Vite), Tailwind CSS, shadcn/ui, Motion, wavesurfer.js, TanStack Query/Table/Virtual; testler Vitest, Playwright ve MSW
* **API:** FastAPI (SSE ile canlı ilerleme), httpx
* **Klasik arayüz:** Gradio, Plotly
* **Çalışma ortamı:** Google Colab (T4 GPU) ve Google Drive, cloudflared tüneli, GitHub Actions; Docker (isteğe bağlı)

## Proje Klasör Yapısı
```text
├── data/               # RTTM referansları, veri araçları (ses dosyaları burada değil, Drive'da)
│   ├── sample/         # Örnek kayıtların referans RTTM'leri
│   └── tools/          # Veri hazırlama betikleri
├── src/                # Ses ve model hattı (her dosyanın sahibi CONTRIBUTING.md'de)
│   └── api/            # FastAPI katmanı (sözleşme: docs/api.md)
├── web/                # Web arayüzü (Vite + React + TypeScript; tasarım: web/TASARIM.md)
├── notebooks/          # Colab defterleri (deneyler, test değerlendirmesi, uzun kayıt, web demosu)
├── tests/              # Python testleri (pytest; model indirmeden ve internetsiz)
├── docs/               # Belgeler: arayüz sözleşmesi, API, deneyler, sözlük, ekran görüntüleri
├── app.py              # python app.py --web: web arayüzü + API; python app.py: klasik Gradio
├── requirements.txt    # Python bağımlılıkları
├── CONTRIBUTING.md     # Dal, PR ve commit kuralları
└── README.md           # Proje tanıtım dosyası
```

## Kullanım
```bash
python -m src.main <girdi_ses> -o <cikti.rttm> [--yontem ecapa|mfcc] [--konusmaci-sayisi N] [--esik E] [--e4] [--maks-sure SN]
```
Varsayılan yöntem **ECAPA**'dır (Hafta 4'te VoxConverse dev değerlendirme yarısında en iyi sonuç). MFCC için `--yontem mfcc` verin. Eşik verilmezse yöntemin eğitim yarısında ayarlanmış eşiği `src/varsayilanlar.json`'dan alınır; `--esik E` veya `--konusmaci-sayisi N` ile değiştirilebilir. Toplu deneyler için `python -m src.toplu` ve `notebooks/hafta4_deneyler.ipynb`. VoxConverse test setinde değerlendirme (E4 ve seçilen E4+E8+E7; ayarlar dev setinden aynen) ve hız ölçümü için `notebooks/test_degerlendirme.ipynb` (Colab).
ECAPA'da hat varsayılan olarak dev eğitim yarısında seçilen **E4+E8+E7** yapılandırmasıyla çalışır (`src/varsayilanlar.json`: Silero VAD eşiği 0,4, küme destek sınırı 4 pencere, sınır iyileştirme açık); `--e4` Hafta 4'teki eski hattı verir, gerekçe ve sonuçlar için bkz. [docs/deneyler.md](docs/deneyler.md). Tek tek ayarlamak için `--silero-esik`, `--min-sessizlik-ms`, `--min-destek-pencere N` (otomatik kipte en çok N pencereye dayanan küçük kümeleri, en yakın ana kümenin merkezi AHC eşiği içindeyse birleştirir; 0 kapalı) ve `--sinir-iyilestirme`/`--no-sinir-iyilestirme` kullanılır. Web API'de `KT_HAT=e4` eski hattı verir ([docs/api.md](docs/api.md)). MFCC her zaman eski hattı kullanır. `--maks-sure SN` en uzun girdi süresini belirler; 0 sınırsızdır. Çıkış kodları: 0 başarılı, 1 girdi hatası (bulunamadı/bozuk/desteklenmeyen), 2 iç hata. Modül fonksiyonları ve veri tipleri için bkz. [docs/arayuz.md](docs/arayuz.md); katkı kuralları için [CONTRIBUTING.md](CONTRIBUTING.md).

## CPU iş parçacıkları

ECAPA CPU iş parçacığı sayısı varsayılan olarak `min(4, os.cpu_count() or 1)` değerindedir; `KT_ECAPA_CPU_THREADS` ile değiştirilebilir. İsteğe bağlı `KT_ECAPA_CPU_INTEROP_THREADS` PyTorch'un iş parçacıkları arası sayısını ayarlar. Örneğin `KT_ECAPA_CPU_THREADS=4 KT_ECAPA_CPU_INTEROP_THREADS=1 python app.py`. Ayarlar Silero içe aktarıldıktan sonra uygulanır; CUDA kullanılabilir olduğunda PyTorch iş parçacığı ayarlarına dokunulmaz. Docker Compose CPU kipinde 4/1 değerlerini verir; `.env` ile değiştirebilirsiniz.

## Arayüzü çalıştırma

### Web arayüzü (önerilen)

**En kolay yol, Colab:** [notebooks/web_demo.ipynb](notebooks/web_demo.ipynb) defterini Colab'da açın, çalışma zamanını T4 GPU yapın, sol menüdeki **Gizli Anahtarlar**'a `KT_DEMO_SIFRE` adıyla bir demo şifresi ekleyin ("Not defterinden erişim" açık) ve **Tümünü çalıştır** deyin. Defter bağımlılıkları kurar, arayüzü derler ve `python app.py --web`'i bir `cloudflared` tüneliyle genel bir `trycloudflare.com` adresine açar. Adres her çalıştırmada değişir; arayüz önce demo şifresini sorar. Aynı adresin sonuna `/klasik` eklenirse eski Gradio arayüzü açılır.

`web/` altındaki arayüz (ses stüdyosu kimliği: konuşmacı küreleri, renkli dalga biçimi, ayrıntılar ve teknik görünüm) FastAPI katmanı (`src/api/`, sözleşme: [docs/api.md](docs/api.md)) üzerinden çalışır. Yerelde tek komutla ikisi birlikte açılır:

```bash
cd web && npm ci && npm run build && cd ..   # arayüzü bir kez derleyin (web/dist)
python app.py --web                          # http://127.0.0.1:7860 (arayüz kökte, API /api'de, klasik Gradio /klasik'te)
```

Demo kilidi için `KT_DEMO_SIFRE` verin (tanımlıysa arayüz önce şifre ister; oturum çerezi 12 saat geçerlidir); örnek kayıtlar için `KT_ORNEK_DIZIN`, diğer ayarlar için [docs/api.md](docs/api.md) bölüm 2. Akış: ses yükle, örnek seç ya da **Bağlantıdan ekle** (herkese açık Google Drive linki veya doğrudan HTTPS ses linki; yalnızca HTTPS, iç ağ adresleri reddedilir, boyut ve süre sınırı var) → canlı ilerleme (SSE) → sonuç ekranı (kim ne kadar konuştu, konuşma akışı, oynatıcı) → **Ayrıntıları göster** (segment tablosu, konuşmacı adlandırma, konuşmacı sayısı/hassasiyetle yeniden analiz, RTTM/CSV/JSON indirme) → **Teknik görünüm** (DER/JER/F1 ve hatalı süre oranı, ses izi haritası, benzerlik matrisi, aşama süreleri, ham RTTM) ve **Nasıl çalışır?** sayfası. Doğruluk ölçüleri için analizden önce **İsteğe bağlı ayarlar → Referans RTTM** verilir (`data/sample/` içindeki RTTM'ler örnek kayıtlarla aynı adlıdır). Biten analizler **Geçmiş** panelinde tarayıcıda (IndexedDB, en çok 30 kayıt; 50 MB altı ses de) saklanır ve sunucuya gitmeden yeniden açılır. Varsayılan hat E4+E8+E7'dir; `KT_HAT=e4` eski hattı verir.

Derlenmiş arayüz her `main` güncellemesinde GitHub Actions ile [web-son](https://github.com/HekimSefkan/Konusmaci-Tespiti/releases/tag/web-son) sürümüne `web-dist.zip` olarak yüklenir.

**Geliştirme:** `cd web && npm run dev` (Vite, `/api` isteklerini `127.0.0.1:7860`'a yönlendirir) ya da API olmadan `VITE_SAHTE_API=1 npm run dev` (MSW sahte API). Testler internetsiz çalışır: `npm test` (Vitest), `npm run test:e2e` (Playwright + MSW), `npm run test:e2e:gercek` (gerçek FastAPI + sahte hat, model indirmez; önce `npm run build`).

### Klasik Gradio arayüzü

Gradio web arayüzü ses dosyasını (WAV, MP3, FLAC; en fazla 1800 sn) hattan geçirir; kimin ne zaman konuştuğunu, konuşmacı değişim noktalarını ve referans verilirse doğruluğu (DER, JER, değişim F1; ±0,25 sn collar, örtüşme dahil) gösterir.

**Colab'da (önerilen):** [notebooks/arayuz_demo.ipynb](notebooks/arayuz_demo.ipynb) defterini açın ve hücreleri sırayla çalıştırın. Defter Drive'ı bağlar, repoyu günceller, bağımlılıkları Colab'ın torch'u ile kurar, ortam değişkenlerini Drive'a ayarlar (`Hafta7/kullanicilar.json`, `Hafta7/gecmis`) ve `python app.py --share` ile başlatır. Çıktıdaki `https://….gradio.live` bağlantısını açın.

**Yerelde:**

```bash
python app.py
```
Varsayılan olarak yalnızca `http://127.0.0.1:7860` adresinde yerel çalışır (`--port` ile değiştirilebilir). `--share` isteğe bağlı olarak süreç çalıştığı sürece geçerli genel, geçici bir Gradio bağlantısı üretir; sabit web adresi veya dağıtım sağlamaz. Sabit genel adres için ayrıca host, alan adı ve HTTPS ters vekil yapılandırılmalıdır. Kurulum için aşağıdaki "Kurulum" bölümüne bakın; `gradio` ve `plotly` `requirements.txt`'tedir.

**Kullanım akışı:**
1. Açılışta **Kayıt ol** (ad, e-posta, en az 8 karakterlik şifre) veya **Giriş yap**. Oturum tarayıcıda tutulur; sayfa yenilense de açık kalır, **Çıkış** ile kapanır.
2. **Analiz** sekmesinde ses dosyasını yükleyin (ya da "Sunucudaki ses yolu"na izinli klasöre göre bir yol yazın, ör. `Hafta2/ornek_ses/sldwj_000.0-090.0.wav`) ve **Analiz et**'e basın. İlk analizde modeller yüklenir (1–2 dk). Yöntem (ECAPA varsayılan, MFCC), konuşmacı sayısı ve eşik (0 = otomatik) ve referans RTTM "Gelişmiş ayarlar"dadır. Referans verilmezse aynı adlı `data/sample/` RTTM'i otomatik referans alınır.
3. Sonuçlar: özet cümlesi, özet kartları, ses oynatıcı, etkileşimli zaman çizelgesi (plotly), konuşmacı süreleri (Ad hücresi düzenlenerek konuşmacılara ad verilir), segmentler (▶ ile dinleme, ◀ Önceki / Sonraki ▶, seçili segment çizelgede vurgulanır) ve RTTM / CSV / JSON indirme.
4. Sağ üstteki **Basit / Gelişmiş** anahtarı görünümü yeniden analiz yapmadan değiştirir. Gelişmiş: `spkNN` etiketleri, Referans / Sistem / VAD gruplu çizelge, değişim noktaları, Doğruluk (DER/JER/F1, bileşenler, hata çizelgesi, değişim eşleşmeleri), Hat ayrıntıları (aşama süreleri, benzerlik ısı haritası), ham RTTM.
5. **Geçmiş** sekmesi yalnızca kendi analizlerinizi listeler; kayıt yeniden hesaplamadan açılır veya silinir. **Hakkında** sekmesi sistemi ve doğrulama sonucunu özetler.

| Ortam değişkeni | Etkisi |
|---|---|
| `KT_KULLANICI_DB` | Hesapların JSON dosyası (şifreler scrypt + tuzla); yoksa `~/.konusmaci-tespiti/kullanicilar.json`. |
| `KT_KAYIT_ACIK` | `0` ise yeni kayıt kapalı (yalnızca giriş). Kayıt açıkken `--share` bağlantısını yalnızca güvendiğiniz kişilerle paylaşın; uygulama bu konuda uyarı yazar. |
| `KT_IZINLI_DIZIN` | "Sunucudaki ses yolu" yalnızca bu klasörün altındaki dosyaları açar (`../` ve sembolik bağlantıyla kaçış engellenir); yoksa alan gizlenir. |
| `KT_GECMIS_DIZIN` | Analiz geçmişi; her kullanıcının kayıtları kendi alt klasöründe (`sonuc.json`, RTTM, 50 MB altıysa ses kopyası). Yoksa geçmiş kapalı. |

Güvenlik: aynı e-postaya 5 hatalı girişten sonra 5 dk bekleme; her işlem önce oturumu sunucuda doğrular; API sayfası ve istemci erişimi kapalıdır. Arayüz mantığı `src/arayuz.py`, hesaplar `src/hesap.py`, geçmiş `src/gecmis.py`, etkileşimli çizimler `src/gorsel_etkilesimli.py`'dedir (ayrıntı: [docs/arayuz.md](docs/arayuz.md) 3.15–3.18).

### Docker ve Google girişi (isteğe bağlı, klasik arayüz)

Yerel ve Docker kullanımı varsayılan olarak loopback ile sınırlıdır. Yerel Gradio arayüzünde `--share` isteğe bağlı geçici bir genel bağlantı üretir; sabit public host henüz seçilmedi. İsteğe bağlı Google OIDC girişi için kararlı HTTPS URL ve Google OAuth ayarları gerekir; bunlar sağlanana kadar yerel e-posta/şifre girişi kullanılır. Sırlar repoya eklenmez. Ayrıntılar için [Hafta 8 dağıtım notlarına](docs/hafta8-web-deployment.md) bakın.

## Sonuçlar

Ayarlar (eşikler, MFCC ölçeği) yalnızca VoxConverse dev setinin eğitim yarısında seçildi; test seti (232 kayıt) bu ayarlar değiştirilmeden bir kez çalıştırıldı. DER: ±0,25 sn collar, örtüşme dahil. Değişim F1: ±0,5 sn, mikro.

| Deney | Dev DER | Test DER | Test JER | Test değişim F1 |
|---|---|---|---|---|
| E2 – MFCC + AHC | %28,29 | %36,66 | %60,88 | 0,259 |
| E4 – ECAPA + AHC | %6,13 | %9,23 | %17,93 | 0,571 |
| **E4+E8+E7 – ECAPA + VAD ayarı + küme birleştirme + sınır iyileştirme (varsayılan)** | **%5,46 (değerlendirme yarısı)** | **%8,64** | **%19,52** | **0,592** |
| E5 – ECAPA + değişim modeli (eşik 0,70) | %8,69 | %10,78 | %21,84 | 0,545 |

E4 test sonucu Hafta 9'da yeniden çalıştırıldı ve birebir aynı çıktı (%9,23 / %17,93 / 0,571). E4+E8+E7 ayarları dev eğitim yarısında seçildi, test seti bir kez çalıştırıldı. JER artışı: az konuşan kişilerin kümeleri birleştirildiği için JER'de kayıp, DER ve F1'de kazanç var.

90 sn ses için medyan süre: Colab Tesla T4 GPU'da E4 1,31 sn, E4+E8+E7 1,51 sn (hedef ≤ 45 sn). CPU'da ECAPA ortama göre 36–68 sn sürüyor.

**Uzun kayıtlar (Colab T4):** 30 dk 25 sn, 60 dk 64 sn, 120 dk 157 sn (tepe bellek 5,0 GB). 4.000 pencereyi aşan kayıtlarda kümeleme iki aşamalı çalışır; hız ve bellek kazancının bedeli olarak 30 dk'lık kayıtta DER 0,118'den 0,149'a çıkar. Ayrıntılar, konuşmacı sayısına göre kırılım ve sınırlılıklar: [docs/deneyler.md](docs/deneyler.md).

**Sınırlılıklar:** Aynı anda konuşulan bölgeler tek konuşmacıya atanır; çok kısa konuşan kişiler başka bir kümeye katılabilir (JER artışının nedeni); müzik veya güçlü gürültü altındaki konuşmayı VAD kaçırabilir.

## Kurulum

### Ön koşullar
- **Python 3.10 veya 3.12** (64 bit). `requirements.txt` her iki sürüm için Windows ve Linux'ta hazır paketlerle (wheel) kurulur; C++ derleyici gerekmez.
- **Git**
- **ffmpeg** (mp3 dosyalarını okumak için)
- Yaklaşık 3 GB boş disk alanı (Windows'ta ölçülen: sanal ortam ~1,9 GB, ECAPA modeli ~0,1 GB)

### Windows

1. **Python'u kurun.** python.org'dan Python 3.10 (veya 3.12) yükleyicisini indirin. Kurulum ekranında **"Add Python to PATH"** kutusunu işaretleyin.
2. **Sürümü doğrulayın.** PowerShell açın (3.12 kullanıyorsanız `-3.12` yazın):
   ```powershell
   py -3.10 --version
   ```
3. **ffmpeg'i kurun.**
   ```powershell
   winget install Gyan.FFmpeg
   ```
   Kurulumdan sonra PowerShell'i kapatıp yeniden açın ve `ffmpeg -version` ile doğrulayın.
4. **Depoyu indirin.**
   ```powershell
   git clone https://github.com/HekimSefkan/Konusmaci-Tespiti.git
   cd Konusmaci-Tespiti
   ```
5. **Sanal ortam oluşturun ve etkinleştirin.**
   ```powershell
   py -3.10 -m venv .venv
   .venv\Scripts\activate
   ```
   "Bu sistemde betik çalıştırma devre dışı" hatası alırsanız bir kez şunu çalıştırın ve tekrar deneyin:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```
   Etkinleşince satır başında `(.venv)` görünür.
6. **Bağımlılıkları kurun.**
   ```powershell
   python -m pip install --upgrade pip
   pip install -r requirements.txt
   ```
   Ölçülen süre: temiz kurulum yaklaşık 10 dakika (Windows 11, Python 3.10, ev interneti; torch CPU paketi ~200 MB). Süre bağlantı hızına göre değişir.
7. **Kurulumu doğrulayın.**
   ```powershell
   python tests/kurulum_kontrol.py
   ```
   Paketlerin yüklenmesini ve küçük duman testlerini (MFCC, Silero VAD, WebRTC VAD, DER, SpeechBrain ECAPA) çalıştırır; sonunda `KURULUM: OK` yazmalıdır. İlk çalıştırmada ECAPA modeli (~85 MB) indirilir ve kullanıcı önbelleğine (`~/.cache/konusmaci-tespiti`) kaydedilir; modeli indirmeden denemek için `python tests/kurulum_kontrol.py --hizli`.

### Google Colab

Hazır defterler (`notebooks/`) kurulumu kendileri yapar ve Colab'ın kendi torch'unu kullanır; web arayüzü için [notebooks/web_demo.ipynb](notebooks/web_demo.ipynb) yeterlidir. Aşağıdaki adımlar yalnızca boş bir defterde elle kurulum içindir. Colab'ın varsayılan Python'u 3.10'dan yenidir (`!python --version` ile bakın); `requirements.txt` 3.12 için doğrulanmıştır.

1. [colab.research.google.com](https://colab.research.google.com) adresinde **Yeni not defteri** açın. GPU gerekmez; varsayılan CPU çalışma zamanı yeterlidir.
2. **Depoyu indirin.**
   ```python
   !git clone https://github.com/HekimSefkan/Konusmaci-Tespiti.git
   %cd Konusmaci-Tespiti
   ```
3. **ffmpeg'i kurun** (Colab'da genelde hazırdır).
   ```python
   !apt-get install -y ffmpeg
   ```
4. **Bağımlılıkları kurun.**
   ```python
   !pip install -r requirements.txt
   ```
   Colab'da torch önceden kuruludur; `requirements.txt` torch'u `2.5.1` (CPU sürümü, `--extra-index-url` satırı sayesinde) olarak sabitlediği için Colab'ın torch'u bu sürümle değiştirilir. Böylece Windows ve Colab aynı sürümü kullanır. Ek dosya gerekmez.
5. **Çalışma zamanını yeniden başlatın.** Kurulum Colab'ın önceden yüklü numpy gibi paketlerini değiştirir: *Çalışma zamanı → Oturumu yeniden başlat*. Yeniden başlattıktan sonra 2–4. adımları tekrarlamanız gerekmez.
6. **Kurulumu doğrulayın.**
   ```python
   !python tests/kurulum_kontrol.py
   ```
   Çıktının sonunda `KURULUM: OK` yazmalıdır.

### Notlar ve sorun giderme

- **`webrtcvad`:** Artık C++ derleyici gerekmez. `requirements.txt` kaynak paket olan `webrtcvad` yerine hazır paketi olan `webrtcvad-wheels` kullanır; kodda yine `import webrtcvad` yazılır. Eski bir ortamda `webrtcvad` kuruluysa `pip uninstall webrtcvad` yapıp `pip install -r requirements.txt` komutunu tekrar çalıştırın.
- **mp3 açılmıyor:** `ffmpeg -version` komutunun çalıştığını ve ffmpeg'in PATH'te olduğunu doğrulayın.
- **Colab'da sürüm çakışması uyarısı:** Colab önceden yüklü paketlerle çakışma bildirebilir (yalnızca uyarıdır, çoğu zaman çalışmayı engellemez). Sorun çıkarsa hata mesajındaki paketin sürümünü not edin, `requirements.txt` dosyasını buna göre güncelleyin ve değişikliği bu README'ye yansıtın.
- **`ModuleNotFoundError`:** Sanal ortamın etkin olduğunu (satır başında `(.venv)`) ve kurulumun hatasız bittiğini kontrol edin.
- **SpeechBrain modeli ilk çalıştırmada indirilir.** İnternet bağlantısı gerekir; model dosyaları önbelleğe alınır. Windows'ta modeli çağırırken `local_strategy=LocalStrategy.COPY` verin; aksi halde "Gereken ayrıcalık istemci tarafından sağlanmıyor" (WinError 1314) hatası çıkar (`tests/kurulum_kontrol.py` örnek kullanım içerir).
- **Silero VAD ve Türkçe karakterli yol:** Windows'ta `load_silero_vad()` varsayılan modeli `Sınıf` gibi ASCII dışı yollarda açamaz; `load_silero_vad(onnx=True)` kullanın.
- **Sürüm sabitleme:** `requirements.txt` içindeki tüm sürümler `==` ile sabittir; sürümleri değiştirmeden önce `python tests/kurulum_kontrol.py` komutunu yeniden çalıştırın.
