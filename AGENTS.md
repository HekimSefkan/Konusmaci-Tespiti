# AGENTS.md — Konuşmacı Tespiti

Bu dosya, repoda çalışan tüm yapay zekâ araçları (Claude Code, GitHub Copilot ve diğer kodlama ajanları) için ortak kuralları ve alan sınırlarını tanımlar.

## Proje Özeti
**Konuşmacı Tespiti (Speaker Diarization)**, çoklu konuşmacı içeren ses kayıtlarında *"Kim, ne zaman konuştu?"* sorusunu yanıtlayan sistemdir.
- **Ses işleme ve model hattı (`src/`):** 16 kHz mono ön işleme, Silero VAD ile konuşma bölgesi tespiti, ECAPA-TDNN (192 boyut) veya MFCC (26 boyut) gömmeleri, kosinüs uzaklıklı AHC kümeleme ve isteğe bağlı değişim noktası tahmini (E5).
- **Web arayüzü (`web/`):** Ses stüdyosu kimliğinde modern React + TypeScript istemcisi (MSW ile çevrimdışı/sahte API desteği dâhil).

## Alan Sahipliği
Her araç yalnızca kendi sorumluluk alanında değişiklik yapar; diğer alanlara dokunulması gerektiğinde ilgili alanın sahibiyle PR üzerinden koordine olunur:

| Alan | Sorumlu Araç | Kapsam |
|---|---|---|
| `web/` | **Claude Code** ve **Copilot** | Vite + React + TypeScript arayüzü, `web/TASARIM.md`, MSW sahte API, Vitest ve Playwright testleri |
| `src/`, `tests/`, `notebooks/`, `app.py`, `docs/` | **Claude Code** ve **Copilot** | Python ses/ML hattı, API sunucusu, Python testleri, defterler ve teknik belgeler |
| `AGENTS.md` | Ortak | Tüm ajanlar için proje kuralları (yalnızca açık görevle güncellenir) |

> İnsan ekip üyelerinin modül sahipliği ve Python arayüz sözleşmeleri için [CONTRIBUTING.md](CONTRIBUTING.md) ve [docs/arayuz.md](docs/arayuz.md) dosyalarına bakın.

## Zorunlu Kurallar
1. **`main` dalına doğrudan push yapılmaz.** Tüm değişiklikler ayrı bir dalda geliştirilir ve Pull Request (PR) ile `main`'e sunulur.
2. **Dal adlandırma önekleri:**
   - Antigravity: `ag/<konu>` (ör. `ag/web-iskelet`)
   - Claude Code: `cc/<konu>`
   - Copilot: `copilot/<konu>`
3. **Commit mesajları Türkçe olmalıdır.** Kısa, eylem odaklı ve ne yapıldığını açıkça anlatan mesajlar yazılır (`düzeltme`, `son hali` gibi belirsiz mesajlar kullanılmaz).
4. **Testler model indirmeden ve internetsiz çalışmalıdır.** Python testleri model ağırlığı indirmeden sahte/hafif girdilerle, web testleri (Vitest ve Playwright) ise MSW sahte API (`VITE_SAHTE_API=1`) ile tamamen çevrimdışı çalışır.
5. **VoxConverse test seti yalnızca final değerlendirmede kullanılır.** Hiperparametre ayarı, eşik seçimi, hata ayıklama veya arayüz demosu için test seti verisi kullanılmaz.
6. **Gizli bilgi ve yerel yol yasaktır.** Token, şifre, API anahtarı, kişisel e-posta adresi, kullanıcı adı veya makineye özgü mutlak dosya yolları (`C:\Users\...`, `/home/...`) repoya eklenmez.
7. **Ses dosyaları ve büyük ikili dosyalar repoya girmez.** `.wav`, `.mp3`, `.flac` ve 1 MB üstü medya dosyaları `.gitignore` ile dışarıda tutulur; yalnızca `data/sample/*.rttm` gibi küçük referans dosyaları izlenir.
