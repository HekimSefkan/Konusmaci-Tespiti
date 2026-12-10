"""Analiz işleyicisi: model ısınması, hattın çalıştırılması, SSE olayları ve /yeniden (yalnızca kümeleme).

Hat ve kümeleme işlevleri enjekte edilebilir; testler modelsiz sahte hat verir.
"""
import logging
import os
import threading
import time

import numpy as np

from .. import main as ana, onbellek as onb, ses_girdi, varsayilanlar
from . import sonuc as sn
from .modeller import AsamaAdi, SseAsama

GUNLUK = logging.getLogger("kt.api")
KUMELEME_PAYI = 0.9  # kümeleme aşamasının ilk %90'ı kümeleme, kalanı "Sonuç hazırlanıyor"
MODEL_BEKLEME_METNI = "Modeller hazırlanıyor"
GECERLI_ASAMALAR = set(AsamaAdi.__args__)


class ApiHatasi(Exception):
    """HTTP yanıtına çevrilen hata: {hata:{kod,mesaj}}."""

    def __init__(self, durum: int, kod: str, mesaj: str):
        super().__init__(mesaj)
        self.durum, self.kod, self.mesaj = durum, kod, mesaj


def _ortam_acik(ad: str) -> bool | None:
    """Ortam değişkeni 1/true/yes/evet ise True, 0/false/no/hayir ise False, yoksa None."""
    deger = os.environ.get(ad, "").strip().lower()
    if deger in {"1", "true", "yes", "evet"}:
        return True
    if deger in {"0", "false", "no", "hayir", "hayır"}:
        return False
    return None


def hat_ayarlari(yontem: str, konusmaci_sayisi: int | None) -> dict:
    """API'nin hat ayarı: varsayilanlar.json'daki seçilen E4+E8+E7.

    KT_HAT=e4 eski E4 davranışını verir; KT_SINIR_IYILESTIRME=0/1 yalnızca sınır iyileştirmeyi değiştirir.
    """
    e4 = os.environ.get("KT_HAT", "").strip().lower() == "e4"
    return ana.hat_ayarlari(yontem, konusmaci_sayisi, e4, sinir_iyilestirme=_ortam_acik("KT_SINIR_IYILESTIRME"))


def varsayilan_hat(yol, yontem, konusmaci_sayisi, esik, ilerleme):
    """Gerçek hat; seçilen E4+E8+E7 yapılandırmasıyla (KT_HAT=e4 ile eski davranış, KT_SINIR_IYILESTIRME=0/1)."""
    ayar = hat_ayarlari(yontem, konusmaci_sayisi)
    return ana._hat_ayrintili(
        yol, yontem, konusmaci_sayisi, esik, ses_girdi.MAKS_SURE_SN, ayar.pop("min_destek_pencere"), ilerleme,
        **ayar,
    )


def varsayilan_kumele(bolgeler, pencereler, X, konusmaci_sayisi, esik, *, ses=None, sr=None,
                     yontem=ana.VARSAYILAN_YONTEM):
    """Gerçek kümeleme adımı: /yeniden de ilk analizle aynı ayarı (küme destek sınırı, sınır iyileştirme) kullanır."""
    ayar = hat_ayarlari(yontem, konusmaci_sayisi)
    sinir = ayar["sinir_iyilestirme"] and ses is not None and sr is not None
    return ana.segmentleri_kumele(bolgeler, pencereler, X, konusmaci_sayisi, esik, ses, sr, yontem,
                                  ayar["min_destek_pencere"], sinir)


def modelleri_isit() -> None:
    """Silero VAD ve ECAPA'yı yükler, 1 sn'lik sessizlikle bir kez çalıştırır (ilk istek yavaş kalmasın)."""
    from .. import oznitelik, vad

    vad._silero_modeli()
    oznitelik.ecapa_modeli()
    sessizlik = np.zeros(ses_girdi.SR, dtype=np.float32)
    vad.konusma_bolgeleri(sessizlik, ses_girdi.SR)
    oznitelik.vektorler(sessizlik, ses_girdi.SR, [(0.0, 1.0)], "ecapa")


def cihaz_bilgisi() -> tuple[str, str | None]:
    """("gpu" | "cpu", GPU adı | None). torch yoksa ("cpu", None)."""
    try:
        import torch
    except ImportError:
        return "cpu", None
    if torch.cuda.is_available():
        return "gpu", torch.cuda.get_device_name(0)
    return "cpu", None


class Isinma:
    """Uygulama açılırken arka planda cihazı belirler ve modelleri ısıtır; /api/saglik bunu gösterir."""

    def __init__(self, isit=modelleri_isit, cihaz=cihaz_bilgisi):
        self._isit = isit
        self._cihaz = cihaz
        self.bitti = threading.Event()
        self.hata: str | None = None
        self.cihaz = "belirleniyor"
        self.gpu_adi: str | None = None
        self._is_parcacigi: threading.Thread | None = None

    @property
    def hazir(self) -> bool:
        return self.bitti.is_set() and self.hata is None

    def baslat(self) -> None:
        if self._is_parcacigi is None:
            self._is_parcacigi = threading.Thread(target=self._calis, name="kt-isinma", daemon=True)
            self._is_parcacigi.start()

    def _calis(self) -> None:
        try:
            self.cihaz, self.gpu_adi = self._cihaz()
            self._isit()
        except Exception as e:  # ısınma hatası uygulamayı düşürmez; işler HAZIR_DEGIL ile biter
            self.hata = f"{type(e).__name__}: {e}"
            GUNLUK.exception("model ısınması başarısız")
        finally:
            self.bitti.set()


class Isleyici:
    def __init__(self, hat=varsayilan_hat, kumele=varsayilan_kumele, onbellek: onb.HatOnbellegi | None = None,
                 isinma: Isinma | None = None, yontem: str = ana.VARSAYILAN_YONTEM):
        self.hat = hat
        self.kumele = kumele
        self.onbellek = onbellek if onbellek is not None else onb.HatOnbellegi()
        self.isinma = isinma
        self.yontem = yontem

    def _cihaz(self) -> str:
        return self.isinma.cihaz if self.isinma and self.isinma.cihaz != "belirleniyor" else "cpu"

    def isle(self, kayit) -> None:
        """Kuyruğun çalışan iş parçacığında bir analizi baştan sona yürütür; istisna fırlatmaz."""
        kayit.durum = "calisiyor"
        try:
            if self.isinma is not None and not self.isinma.bitti.is_set():
                kayit.olay_ekle("asama", {"ad": "hazirlik", "oran": 0.0, "metin": MODEL_BEKLEME_METNI})
                self.isinma.bitti.wait()
            if self.isinma is not None and self.isinma.hata:
                raise ApiHatasi(503, "HAZIR_DEGIL", "Modeller yüklenemedi; sunucu günlüğüne bakın.")
            sonuc = self._analiz(kayit)
            with kayit.kilit:
                kayit.sonuc = sonuc
                kayit.durum = "tamam"
            kayit.olay_ekle("tamam", {"id": kayit.kimlik})
        except ApiHatasi as e:
            self._hata(kayit, e.mesaj)
        except (FileNotFoundError, ValueError) as e:
            self._hata(kayit, sn.hata_metni(kayit.dosya_adi, e))
        except Exception as e:
            GUNLUK.exception("analiz başarısız (%s)", kayit.kimlik)
            self._hata(kayit, sn.hata_metni(kayit.dosya_adi, e))

    @staticmethod
    def _hata(kayit, mesaj: str) -> None:
        with kayit.kilit:
            kayit.durum = "hata"
            kayit.hata = mesaj
        kayit.olay_ekle("hata", {"mesaj": mesaj})

    def _analiz(self, kayit):
        def ilerleme(ad, oran, metin, **ek):
            if ad not in GECERLI_ASAMALAR:
                return
            if ad == "kumeleme":
                oran = oran * KUMELEME_PAYI
            veri = {"ad": ad, "oran": min(max(float(oran), 0.0), 1.0), "metin": str(metin)}
            if ad == "vad" and ek.get("bolgeler") is not None:
                veri["vad_bolgeleri"] = [(round(float(a), 3), round(float(b), 3)) for a, b in ek["bolgeler"]]
            kayit.olay_ekle("asama", SseAsama(**veri).model_dump(exclude_none=True))

        t0 = time.perf_counter()
        r = self.hat(kayit.ses_yolu, kayit.yontem, kayit.konusmaci_sayisi, kayit.esik, ilerleme)
        islem_sn = time.perf_counter() - t0
        self.onbellek.koy(onb.anahtar(kayit.sha256, kayit.yontem), {
            "ses": r["ses"], "sr": r["sr"], "bolgeler": r["bolgeler"], "pencereler": r["pencereler"],
            "X": r["X"], "ses_sn": r["ses_sn"], "sureler": r["sureler"],
        })

        # Hat'tan gelen "kumeleme" olayları yukarıda 0.9 ile ölçeklendi; sonuç hazırlama 0.9-1.0 arasını yazar.
        def hazirlik_olay(oran, metin):
            kayit.olay_ekle("asama", {"ad": "kumeleme", "oran": round(KUMELEME_PAYI + (1 - KUMELEME_PAYI) * oran, 4),
                                      "metin": metin})

        dalga = sn.dalga_zarfi(r["ses"], r["sr"]) if r["ses"] is not None else ([], 0.0)
        sonuc = sn.sonuc_olustur(
            kimlik=kayit.kimlik, dosya_adi=kayit.dosya_adi, ses_sn=r["ses_sn"], islem_sn=islem_sn,
            segmentler=r["segmentler"], ses=r["ses"], sr=r["sr"], bolgeler=r["bolgeler"],
            pencereler=r["pencereler"], X=r["X"], sureler=r["sureler"], esik=r.get("esik"),
            yontem=kayit.yontem, cihaz=self._cihaz(), referans=kayit.referans, ozel_adlar=kayit.ozel_adlar,
            dalga=dalga, ilerleme=hazirlik_olay)
        kayit.ham = {"islem_sn": islem_sn, "ses_sn": r["ses_sn"], "sureler": dict(r["sureler"]),
                     "kullanilan_esik": r.get("esik"), "dalga": dalga}
        return sonuc

    def yeniden(self, kayit, konusmaci_sayisi: int | None, esik: float | None):
        """Yalnızca kümelemeyi önbellekteki ara sonuçlarla yeniden çalıştırır ve güncel Sonuc'u döndürür.

        Hata: ApiHatasi (analiz bitmemiş: 409 HENUZ_HAZIR; önbellekte yok: 409 ONBELLEK_YOK).
        """
        with kayit.kilit:
            if kayit.durum != "tamam":
                raise ApiHatasi(409, "HENUZ_HAZIR", "Analiz henüz tamamlanmadı.")
            ham = self.onbellek.al(onb.anahtar(kayit.sha256, kayit.yontem))
            if ham is None:
                raise ApiHatasi(409, "ONBELLEK_YOK",
                                "Bu analizin ara sonuçları bellekten atıldı; sesi yeniden yükleyin.")
            kullanilan = esik
            if esik is None and konusmaci_sayisi is None:
                kullanilan = varsayilanlar.esik(kayit.yontem)
            t0 = time.perf_counter()
            segmentler = self.kumele(ham["bolgeler"], ham["pencereler"], ham["X"], konusmaci_sayisi, kullanilan,
                                     ses=ham["ses"], sr=ham["sr"], yontem=kayit.yontem)
            kumeleme_sn = time.perf_counter() - t0
            sureler = dict(ham["sureler"])
            sureler["kumeleme"] = kumeleme_sn
            sonuc = sn.sonuc_olustur(
                kimlik=kayit.kimlik, dosya_adi=kayit.dosya_adi, ses_sn=ham["ses_sn"],
                islem_sn=kayit.ham["islem_sn"], segmentler=segmentler, ses=ham["ses"], sr=ham["sr"],
                bolgeler=ham["bolgeler"], pencereler=ham["pencereler"], X=ham["X"], sureler=sureler,
                esik=None if konusmaci_sayisi is not None else kullanilan, yontem=kayit.yontem,
                cihaz=self._cihaz(), referans=kayit.referans, ozel_adlar={}, dalga=kayit.ham["dalga"])
            kayit.konusmaci_sayisi, kayit.esik = konusmaci_sayisi, esik
            kayit.ozel_adlar = {}  # konuşmacı kodları değişebilir; eski adlar geçersiz
            kayit.sonuc = sonuc
            return sonuc
