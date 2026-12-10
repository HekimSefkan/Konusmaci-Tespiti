"""Örnek sesler: KT_ORNEK_DIZIN klasöründeki dosyalar, ``ornek_kimlik`` ile seçilir.

Güvenlik: kimlik hiçbir zaman yola eklenmez. Klasör taranır ve kimlik, taramada bulunan gerçek
dosyaların uzantısız adlarından biriyle eşleşmek zorundadır; ayrıca kimlik ``[A-Za-z0-9_.-]+`` desenine
uymalıdır. Klasör dışına çıkan (sembolik bağlantılı) dosyalar listelenmez.
Aynı adlı ``data/sample/<kimlik>.rttm`` varsa referans olarak otomatik kullanılır.
"""
import os
import re

from .. import arayuz, cikti, ses_girdi
from .isleyici import ApiHatasi
from .modeller import Ornek

ORTAM = "KT_ORNEK_DIZIN"
KIMLIK_DESENI = re.compile(r"[A-Za-z0-9_.-]+")
REFERANS_DIZINI = os.path.join(arayuz.KOK, "data", "sample")
UZANTI_SIRASI = (".wav", ".flac", ".mp3")  # aynı adlı birden çok dosyada ilk bulunan


def ornek_dizini() -> str | None:
    """KT_ORNEK_DIZIN'in gerçek yolu; tanımlı değilse veya klasör yoksa None."""
    deger = os.environ.get(ORTAM, "").strip()
    if not deger:
        return None
    yol = os.path.realpath(os.path.expanduser(deger))
    return yol if os.path.isdir(yol) else None


def ses_suresi(yol: str) -> float:
    """Sesi çözmeden süre (sn): wav başlığı, flac başlığı, mp3 için librosa. Hata: ValueError/OSError."""
    uzanti = os.path.splitext(yol)[1].lower()
    if uzanti == ".wav":
        return float(ses_girdi.wav_denetle(yol))
    if uzanti == ".flac":
        import soundfile as sf

        return float(sf.info(yol).duration)
    import librosa

    return float(librosa.get_duration(path=yol))


class OrnekDeposu:
    def __init__(self, dizin: str | None, referans_dizini: str = REFERANS_DIZINI):
        self.dizin = os.path.realpath(dizin) if dizin else None
        self.referans_dizini = referans_dizini
        self._sureler: dict[tuple, float] = {}

    def _tara(self) -> dict[str, str]:
        """{kimlik: dosya yolu}: klasördeki geçerli adlı, desteklenen biçimli gerçek dosyalar."""
        if not self.dizin or not os.path.isdir(self.dizin):
            return {}
        bulunan: dict[str, tuple[int, str]] = {}
        with os.scandir(self.dizin) as it:
            for e in it:
                govde, uzanti = os.path.splitext(e.name)
                uzanti = uzanti.lower()
                if uzanti not in UZANTI_SIRASI or not KIMLIK_DESENI.fullmatch(govde) or not govde.strip("."):
                    continue
                try:
                    if not e.is_file():
                        continue
                    gercek = os.path.realpath(e.path)
                    if os.path.normcase(os.path.dirname(gercek)) != os.path.normcase(self.dizin):  # dışarı çıkan bağlantı
                        continue
                except OSError:
                    continue
                oncelik = UZANTI_SIRASI.index(uzanti)
                if govde not in bulunan or oncelik < bulunan[govde][0]:
                    bulunan[govde] = (oncelik, gercek)
        return {k: v[1] for k, v in bulunan.items()}

    def _sure(self, yol: str) -> float | None:
        try:
            st = os.stat(yol)
            anahtar = (yol, st.st_mtime_ns, st.st_size)
            if anahtar not in self._sureler:
                self._sureler[anahtar] = ses_suresi(yol)
            return self._sureler[anahtar]
        except Exception:  # bozuk örnek listede görünmez
            return None

    def referans_yolu(self, kimlik: str) -> str | None:
        """``data/sample/<kimlik>.rttm`` varsa ve okunabiliyorsa yolu."""
        yol = os.path.join(self.referans_dizini, f"{kimlik}.rttm")
        if not os.path.isfile(yol):
            return None
        try:
            cikti.rttm_oku(yol)
        except (OSError, ValueError):
            return None
        return yol

    def liste(self) -> list[Ornek]:
        sonuc = []
        for kimlik, yol in sorted(self._tara().items()):
            sure = self._sure(yol)
            if sure is None:
                continue
            sonuc.append(Ornek(kimlik=kimlik, ad=os.path.basename(yol), sure_sn=round(sure, 3),
                               referansli=self.referans_yolu(kimlik) is not None))
        return sonuc

    def coz(self, kimlik: str) -> tuple[str, str | None]:
        """(ses yolu, referans RTTM yolu | None). Hata: ApiHatasi (400 kimlik geçersiz, 404 örnek yok)."""
        if not isinstance(kimlik, str) or not KIMLIK_DESENI.fullmatch(kimlik) or not kimlik.strip("."):
            raise ApiHatasi(400, "ORNEK_GECERSIZ", "Örnek kimliği yalnızca harf, rakam, '_', '.' ve '-' içerebilir.")
        yol = self._tara().get(kimlik)
        if yol is None:
            raise ApiHatasi(404, "ORNEK_YOK", "İstenen örnek ses bulunamadı.")
        return yol, self.referans_yolu(kimlik)
