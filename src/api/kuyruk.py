"""Analiz kayıtları ve tek çalışanlı iş kuyruğu (tek GPU: işler sırayla çalışır).

Her kayıt kendi olay günlüğünü tutar; SSE istemcileri günlüğü baştan okur, böylece geç bağlanan
istemci de olayları kaçırmaz. Olaylar çalışan iş parçacığından yazılır, asyncio tarafı
``call_soon_threadsafe`` ile uyandırılır.
"""
import asyncio
import threading
from collections import OrderedDict

SON_OLAYLAR = ("tamam", "hata")


class Kayit:
    """Bir analizin durumu. Durumlar: kuyrukta, calisiyor, tamam, hata."""

    def __init__(self, kimlik: str, dosya_adi: str, klasor: str, ses_yolu: str, sha256: str, yontem: str,
                 konusmaci_sayisi: int | None, esik: float | None, referans=None):
        self.kimlik = kimlik
        self.dosya_adi = dosya_adi
        self.klasor = klasor
        self.ses_yolu = ses_yolu
        self.sha256 = sha256
        self.yontem = yontem
        self.konusmaci_sayisi = konusmaci_sayisi
        self.esik = esik
        self.referans = referans            # [(bas, bit, kod)] veya None
        self.durum = "kuyrukta"
        self.hata: str | None = None
        self.sonuc = None                   # modeller.Sonuc
        self.ham: dict = {}                 # islem_sn, ses_sn, sureler, kullanilan_esik, dalga
        self.ozel_adlar: dict[str, str] = {}
        self.kilit = threading.RLock()      # sonuç güncellemeleri (/yeniden, /adlar) için
        self._olaylar: list[tuple[str, dict]] = []
        self._aboneler: list[tuple[asyncio.AbstractEventLoop, asyncio.Event]] = []
        self._olay_kilidi = threading.Lock()

    def olay_ekle(self, ad: str, veri: dict) -> None:
        with self._olay_kilidi:
            self._olaylar.append((ad, veri))
            aboneler = list(self._aboneler)
        for dongu, olay in aboneler:
            try:
                dongu.call_soon_threadsafe(olay.set)
            except RuntimeError:  # istemcinin olay döngüsü kapanmış
                pass

    def olaylar(self, baslangic: int = 0) -> list[tuple[str, dict]]:
        with self._olay_kilidi:
            return list(self._olaylar[baslangic:])

    def abone_ol(self, dongu, olay) -> None:
        with self._olay_kilidi:
            self._aboneler.append((dongu, olay))

    def abone_birak(self, dongu, olay) -> None:
        with self._olay_kilidi:
            self._aboneler = [a for a in self._aboneler if a != (dongu, olay)]

    @property
    def bitti(self) -> bool:
        return self.durum in ("tamam", "hata")


class Kuyruk:
    """Kayıtları ve tek bir çalışan iş parçacığını yönetir.

    ``isle(kayit)`` çalışan iş parçacığında çağrılır ve istisna fırlatmamalıdır (fırlatırsa kayıt hataya alınır).
    ``sil(kayit)``: en çok ``maks_kayit`` kayıt tutulur; fazlası (en eski biten) atılırken çağrılır.
    """

    def __init__(self, isle, maks_kayit: int = 20, sil=None):
        self._isle = isle
        self._maks_kayit = maks_kayit
        self._sil = sil
        self._kayitlar: OrderedDict[str, Kayit] = OrderedDict()
        self._bekleyen: list[Kayit] = []
        self._calisan: Kayit | None = None
        self._kosul = threading.Condition()
        self._dur = False
        self._is_parcacigi: threading.Thread | None = None

    def baslat(self) -> None:
        with self._kosul:
            if self._is_parcacigi is not None and self._is_parcacigi.is_alive():
                return
            self._dur = False
            self._is_parcacigi = threading.Thread(target=self._dongu, name="kt-analiz-calisani", daemon=True)
            self._is_parcacigi.start()

    def durdur(self, bekle_sn: float = 5.0) -> None:
        with self._kosul:
            self._dur = True
            self._kosul.notify_all()
        if self._is_parcacigi is not None:
            self._is_parcacigi.join(bekle_sn)

    def ekle(self, kayit: Kayit) -> int:
        """Kaydı kuyruğa koyar; önündeki iş sayısını (çalışan dahil) döndürür ve ``sira`` olayını yazar."""
        atilacaklar = []
        with self._kosul:
            self._kayitlar[kayit.kimlik] = kayit
            self._bekleyen.append(kayit)
            konum = len(self._bekleyen) - 1 + (1 if self._calisan is not None else 0)
            kayit.olay_ekle("sira", {"konum": konum})
            fazla = len(self._kayitlar) - self._maks_kayit
            for k in list(self._kayitlar.values()):
                if fazla <= 0:
                    break
                if k.bitti and k is not kayit:
                    del self._kayitlar[k.kimlik]
                    atilacaklar.append(k)
                    fazla -= 1
            self._kosul.notify()
        for k in atilacaklar:
            if self._sil is not None:
                self._sil(k)
        return konum

    def al(self, kimlik: str) -> Kayit | None:
        with self._kosul:
            return self._kayitlar.get(kimlik)

    def sira_sayisi(self) -> int:
        """Bekleyen ve çalışan iş sayısı."""
        with self._kosul:
            return len(self._bekleyen) + (1 if self._calisan is not None else 0)

    def tum_kayitlar(self) -> list[Kayit]:
        with self._kosul:
            return list(self._kayitlar.values())

    def _dongu(self) -> None:
        while True:
            with self._kosul:
                while not self._bekleyen and not self._dur:
                    self._kosul.wait()
                if self._dur:
                    return
                kayit = self._bekleyen.pop(0)
                self._calisan = kayit
                for i, bekleyen in enumerate(self._bekleyen):
                    bekleyen.olay_ekle("sira", {"konum": i + 1})
            try:
                self._isle(kayit)
            except Exception as e:  # isle hata fırlatmamalı; yine de kayıt takılı kalmasın
                kayit.durum = "hata"
                kayit.hata = f"Beklenmeyen hata: {type(e).__name__}"
                kayit.olay_ekle("hata", {"mesaj": kayit.hata})
            finally:
                with self._kosul:
                    self._calisan = None
