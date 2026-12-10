"""API testleri için ortak yardımcılar: sahte hat (modelsiz), küçük WAV üretimi, SSE okuma."""
import io
import json
import threading
import time

import numpy as np

from src import main as ana, oznitelik

SR = 16000
SES_SN = 8.0
BOLGELER = [(0.0, 3.0), (3.5, 7.0)]
RTTM_REFERANS = (
    "SPEAKER ref 1 0.000 3.000 <NA> <NA> A <NA> <NA>\n"
    "SPEAKER ref 1 3.500 3.500 <NA> <NA> B <NA> <NA>\n"
)


def wav_baytlari(sure_sn: float = 1.0) -> bytes:
    """Küçük, geçerli bir mono 16 kHz WAV."""
    import soundfile as sf

    t = np.arange(int(SR * sure_sn)) / SR
    tampon = io.BytesIO()
    sf.write(tampon, (0.2 * np.sin(2 * np.pi * 220 * t)).astype(np.float32), SR, format="WAV", subtype="PCM_16")
    return tampon.getvalue()


def vektorler_uret():
    """İki bölge = iki belirgin konuşmacı: (pencereler, X)."""
    pencereler = oznitelik.pencerele(BOLGELER)
    rng = np.random.default_rng(7)
    merkez = rng.normal(size=(2, 192))
    X = np.array([merkez[0 if (a + b) / 2 < 3.25 else 1] + 0.05 * rng.normal(size=192) for a, b in pencereler],
                 dtype=np.float32)
    return pencereler, X


class SahteHat:
    """main._hat_ayrintili biçiminde sonuç üretir; gerçek kümelemeyi kullanır, model kullanmaz."""

    def __init__(self, kapi: threading.Event | None = None, bekleme_sn: float = 0.0):
        self.kapi = kapi
        self.bekleme_sn = bekleme_sn
        self.cagri = 0
        self.aktif = 0
        self.en_cok_aktif = 0
        self._kilit = threading.Lock()

    def __call__(self, yol, yontem, konusmaci_sayisi, esik, ilerleme):
        with self._kilit:
            self.cagri += 1
            self.aktif += 1
            self.en_cok_aktif = max(self.en_cok_aktif, self.aktif)
        try:
            ilerleme("okuma", 0.0, "Ses okunuyor")
            if self.kapi is not None:
                self.kapi.wait(10)
            time.sleep(self.bekleme_sn)
            ilerleme("okuma", 1.0, "Ses okundu")
            ilerleme("vad", 0.0, "VAD")
            ilerleme("vad", 1.0, "2 bölge", bolgeler=list(BOLGELER))
            pencereler, X = vektorler_uret()
            ilerleme("oznitelik", 0.0, "başlıyor")
            ilerleme("oznitelik", 0.5, "yarısı")
            ilerleme("oznitelik", 1.0, "bitti")
            ilerleme("kumeleme", 0.0, "kümeleniyor")
            if esik is None and konusmaci_sayisi is None:
                from src import varsayilanlar
                esik = varsayilanlar.esik(yontem)
            segmentler = ana._hat_segmentleri(BOLGELER, pencereler, X, konusmaci_sayisi, esik)
            ilerleme("kumeleme", 1.0, "bitti")
            n = int(SR * SES_SN)
            ses = (0.3 * np.sin(2 * np.pi * 180 * np.arange(n) / SR)).astype(np.float32)
            return {"segmentler": segmentler, "ses_sn": SES_SN, "ses": ses, "sr": SR, "bolgeler": list(BOLGELER),
                    "pencereler": pencereler, "X": X, "esik": None if konusmaci_sayisi is not None else esik,
                    "sureler": {"okuma": 0.01, "vad": 0.02, "oznitelik": 0.03, "kumeleme": 0.004}}
        finally:
            with self._kilit:
                self.aktif -= 1


def olaylari_oku(istemci, kimlik: str, zaman_asimi: float = 20.0) -> list[tuple[str, dict]]:
    """SSE akışını son olaya (tamam/hata) kadar okur: [(olay adı, veri)]."""
    olaylar, ad = [], None
    bitis = time.time() + zaman_asimi
    with istemci.stream("GET", f"/api/analizler/{kimlik}/olaylar") as r:
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("text/event-stream")
        for satir in r.iter_lines():
            if satir.startswith("event: "):
                ad = satir[7:]
            elif satir.startswith("data: "):
                olaylar.append((ad, json.loads(satir[6:])))
                if ad in ("tamam", "hata"):
                    break
            assert time.time() < bitis, "SSE zaman aşımı"
    return olaylar
