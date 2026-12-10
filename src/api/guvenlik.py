"""Web API güvenliği: demo kilidi (çerez oturumu), hatalı giriş sınırı, yükleme sınırı, CORS ayarı.

Ortam değişkenleri:
  KT_DEMO_SIFRE        : tanımlıysa /api/* (giris ve saglik hariç) çerezli oturum ister; yoksa kilit kapalı.
  KT_MAKS_YUKLEME_MB   : yükleme sınırı, MB (varsayılan 500).
  KT_CORS_KAYNAKLAR    : virgülle ayrılmış izinli adresler (ör. http://localhost:5173); yoksa CORS kapalı.
"""
import hmac
import json
import os
import secrets
import threading
import time

COOKIE_ADI = "kt_oturum"
OTURUM_SN = 12 * 3600
MAKS_DENEME = 5
KILIT_SN = 60
VARSAYILAN_YUKLEME_MB = 500
ZARF_PAYI = 256 * 1024  # çok parçalı gövdenin dosya dışı kısmı için pay (bayt)


def demo_sifresi() -> str | None:
    deger = os.environ.get("KT_DEMO_SIFRE", "")
    return deger or None


def yukleme_siniri_bayt() -> int:
    """KT_MAKS_YUKLEME_MB (varsayılan 500) bayt olarak. Hata: ValueError (pozitif sayı değil)."""
    ham = os.environ.get("KT_MAKS_YUKLEME_MB", "").strip()
    if not ham:
        return VARSAYILAN_YUKLEME_MB * 1024 * 1024
    try:
        mb = float(ham)
    except ValueError as e:
        raise ValueError(f"KT_MAKS_YUKLEME_MB sayı olmalı: {ham!r}") from e
    if mb <= 0:
        raise ValueError(f"KT_MAKS_YUKLEME_MB pozitif olmalı: {ham!r}")
    return int(mb * 1024 * 1024)


def cors_kaynaklari() -> list[str]:
    """KT_CORS_KAYNAKLAR'dan izinli adresler; boş liste = CORS kapalı. '*' kabul edilmez."""
    kaynaklar = [k.strip().rstrip("/") for k in os.environ.get("KT_CORS_KAYNAKLAR", "").split(",") if k.strip()]
    if "*" in kaynaklar:
        raise ValueError("KT_CORS_KAYNAKLAR'da '*' kullanılamaz; adresleri tek tek verin")
    return kaynaklar


class GirisKilitli(Exception):
    """Çok sayıda hatalı denemeden sonra giriş geçici olarak kapalı."""

    def __init__(self, kalan_sn: int):
        super().__init__(f"çok fazla hatalı deneme; {kalan_sn} sn sonra tekrar deneyin")
        self.kalan_sn = kalan_sn


class DemoKilidi:
    """Tek ortak şifreli demo kilidi: bellekte, süreli, rastgele oturum jetonları."""

    def __init__(self, sifre: str | None, saat=time.monotonic, oturum_sn: int = OTURUM_SN,
                 maks_deneme: int = MAKS_DENEME, kilit_sn: int = KILIT_SN):
        self._sifre = sifre
        self._saat = saat
        self._oturum_sn = oturum_sn
        self._maks_deneme = maks_deneme
        self._kilit_sn = kilit_sn
        self._jetonlar: dict[str, float] = {}
        self._denemeler: dict[str, list] = {}  # istemci -> [hatalı sayı, kilit bitişi]
        self._kilit = threading.Lock()

    @property
    def acik(self) -> bool:
        """Kilit etkin mi (şifre tanımlı mı)."""
        return self._sifre is not None

    def giris(self, sifre: str, istemci: str = "") -> str | None:
        """Şifre doğruysa yeni oturum jetonu, yanlışsa None. Hata: GirisKilitli."""
        simdi = self._saat()
        with self._kilit:
            durum = self._denemeler.get(istemci)
            if durum and durum[1] > simdi:
                raise GirisKilitli(int(durum[1] - simdi) + 1)
            if self._sifre is not None and hmac.compare_digest(sifre.encode(), self._sifre.encode()):
                self._denemeler.pop(istemci, None)
                jeton = secrets.token_urlsafe(32)
                self._jetonlar[jeton] = simdi + self._oturum_sn
                self._temizle(simdi)
                return jeton
            durum = self._denemeler.setdefault(istemci, [0, 0.0])
            durum[0] += 1
            if durum[0] >= self._maks_deneme:
                durum[0], durum[1] = 0, simdi + self._kilit_sn
            return None

    def gecerli(self, jeton: str | None) -> bool:
        if not self.acik:
            return True
        if not jeton:
            return False
        simdi = self._saat()
        with self._kilit:
            bitis = self._jetonlar.get(jeton)
            if bitis is None:
                return False
            if bitis <= simdi:
                del self._jetonlar[jeton]
                return False
            return True

    def _temizle(self, simdi: float) -> None:
        for j in [j for j, b in self._jetonlar.items() if b <= simdi]:
            del self._jetonlar[j]


class _SinirAsildi(Exception):
    pass


class YuklemeSiniri:
    """Saf ASGI ara katmanı: ``yol`` adresine POST gövdesi ``en_cok_bayt`` + pay'ı aşarsa 413 döner.

    Gövde akarken sayılır; form ayrıştırılmadan ve dosya diske yazılmadan kesilir
    (Content-Length başlığına güvenilmez, ama büyük bildirim hemen reddedilir).
    """

    def __init__(self, app, yol: str, en_cok_bayt: int, pay: int = ZARF_PAYI):
        self.app = app
        self.yol = yol
        self.sinir = en_cok_bayt + pay

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] != self.yol:
            return await self.app(scope, receive, send)
        uzunluk = dict(scope["headers"]).get(b"content-length", b"")
        if uzunluk.isdigit() and int(uzunluk) > self.sinir:
            return await self._reddet(send)
        alinan = 0
        basladi = False

        async def receive_():
            nonlocal alinan
            mesaj = await receive()
            if mesaj["type"] == "http.request":
                alinan += len(mesaj.get("body", b""))
                if alinan > self.sinir:
                    raise _SinirAsildi()
            return mesaj

        async def send_(mesaj):
            nonlocal basladi
            if mesaj["type"] == "http.response.start":
                basladi = True
            await send(mesaj)

        try:
            await self.app(scope, receive_, send_)
        except _SinirAsildi:
            if basladi:
                raise
            await self._reddet(send)

    async def _reddet(self, send):
        mb = max(self.sinir - ZARF_PAYI, 0) / (1024 * 1024)
        govde = json.dumps({"hata": {"kod": "DOSYA_COK_BUYUK",
                                     "mesaj": f"Yükleme sınırı aşıldı (en fazla {mb:g} MB)."}},
                           ensure_ascii=False).encode()
        await send({"type": "http.response.start", "status": 413,
                    "headers": [(b"content-type", b"application/json; charset=utf-8"),
                                (b"content-length", str(len(govde)).encode()),
                                (b"connection", b"close")]})
        await send({"type": "http.response.body", "body": govde})
