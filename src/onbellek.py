"""Hat ara sonuçları için thread-safe LRU önbellek (web API'nin /yeniden ucu için).

Anahtar: (dosya SHA-256, yöntem). Değer: hattın kümelemeden önceki ara bilgileri
(ses, sr, bolgeler, pencereler, X, ...). En çok ``en_cok_kayit`` kayıt ve toplam
``en_cok_bayt`` bayt tutulur; sınır aşılınca en az kullanılan kayıt atılır.
Tek başına bayt sınırını aşan kayıt hiç saklanmaz.
"""
import hashlib
import threading
from collections import OrderedDict

EN_COK_KAYIT = 4
EN_COK_BAYT = int(1.5 * 1024 ** 3)  # 1,5 GB


def dosya_sha256(yol: str, blok: int = 1 << 20) -> str:
    """Dosyanın SHA-256 özeti (onaltılık); dosya parça parça okunur."""
    h = hashlib.sha256()
    with open(yol, "rb") as f:
        while True:
            parca = f.read(blok)
            if not parca:
                break
            h.update(parca)
    return h.hexdigest()


def anahtar(sha256: str, yontem: str) -> tuple[str, str]:
    """Önbellek anahtarı: (dosya SHA-256, yöntem)."""
    return (sha256, yontem)


def boyut(deger) -> int:
    """Değerin yaklaşık bellek boyutu (bayt): numpy dizileri nbytes, listeler eleman başına tahmini."""
    nbytes = getattr(deger, "nbytes", None)
    if nbytes is not None:
        return int(nbytes)
    if isinstance(deger, dict):
        return sum(boyut(v) for v in deger.values())
    if isinstance(deger, (list, tuple)):
        return 64 * len(deger) + sum(boyut(v) for v in deger if hasattr(v, "nbytes"))
    return 64


class HatOnbellegi:
    """En az kullanılanı atan, kayıt sayısı ve bayt sınırlı, thread-safe önbellek."""

    def __init__(self, en_cok_kayit: int = EN_COK_KAYIT, en_cok_bayt: int = EN_COK_BAYT):
        if en_cok_kayit < 1 or en_cok_bayt < 1:
            raise ValueError("önbellek sınırları pozitif olmalı")
        self.en_cok_kayit = en_cok_kayit
        self.en_cok_bayt = en_cok_bayt
        self._kayitlar: OrderedDict = OrderedDict()  # anahtar -> (deger, bayt)
        self._bayt = 0
        self._kilit = threading.RLock()

    def al(self, anahtar_):
        """Kaydı döndürür ve en yeni kullanılan yapar; yoksa None."""
        with self._kilit:
            kayit = self._kayitlar.get(anahtar_)
            if kayit is None:
                return None
            self._kayitlar.move_to_end(anahtar_)
            return kayit[0]

    def koy(self, anahtar_, deger) -> bool:
        """Kaydı saklar (varsa değiştirir). Tek başına bayt sınırını aşarsa saklamaz ve False döner."""
        bayt = boyut(deger)
        with self._kilit:
            self._at(anahtar_)
            if bayt > self.en_cok_bayt:
                return False
            self._kayitlar[anahtar_] = (deger, bayt)
            self._bayt += bayt
            while len(self._kayitlar) > self.en_cok_kayit or self._bayt > self.en_cok_bayt:
                eski = next(iter(self._kayitlar))
                self._at(eski)
            return True

    def _at(self, anahtar_) -> None:
        kayit = self._kayitlar.pop(anahtar_, None)
        if kayit is not None:
            self._bayt -= kayit[1]

    def sil(self, anahtar_) -> None:
        with self._kilit:
            self._at(anahtar_)

    def temizle(self) -> None:
        with self._kilit:
            self._kayitlar.clear()
            self._bayt = 0

    def __len__(self) -> int:
        with self._kilit:
            return len(self._kayitlar)

    def __contains__(self, anahtar_) -> bool:
        with self._kilit:
            return anahtar_ in self._kayitlar

    def istatistik(self) -> dict:
        with self._kilit:
            return {"kayit": len(self._kayitlar), "bayt": self._bayt}
