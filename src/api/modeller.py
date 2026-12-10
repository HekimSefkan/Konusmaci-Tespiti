"""Web API'nin Pydantic modelleri. Sözleşme: docs/api.md; istemci tipleri: web/src/api/sozlesme.ts.

Alan adları ve yapılar sozlesme.ts ile birebir aynıdır; değişiklik önce docs/api.md'de yapılır.
"""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AsamaAdi = Literal["hazirlik", "okuma", "vad", "oznitelik", "kumeleme"]
DisariBicim = Literal["rttm", "csv", "json"]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


# --- Hata, giriş, sağlık ---

class HataDetay(Model):
    kod: str
    mesaj: str


class HataYaniti(Model):
    hata: HataDetay


class GirisIstegi(Model):
    sifre: str


class GirisYaniti(Model):
    tamam: bool


class SaglikYaniti(Model):
    hazir: bool
    cihaz: str
    gpu_adi: str | None
    sira: int


class Ornek(Model):
    kimlik: str
    ad: str
    sure_sn: float
    referansli: bool


# --- Analiz başlatma ve SSE ---

class AnalizBaslatYaniti(Model):
    id: str
    sira: int


class SseSira(Model):
    konum: int


class SseAsama(Model):
    ad: AsamaAdi
    oran: float = Field(ge=0.0, le=1.0)
    metin: str
    vad_bolgeleri: list[tuple[float, float]] | None = None  # yalnızca VAD tamamlandığında


class SseTamam(Model):
    id: str


class SseHata(Model):
    mesaj: str


# --- Sonuç ---

class OzetBilgisi(Model):
    cumle: str
    konusmaci_sayisi: int
    degisim_sayisi: int


class KonusmaciBilgisi(Model):
    kod: str
    ad: str
    renk: str
    toplam_sn: float
    pay: float
    en_uzun: tuple[float, float]


class Segment(Model):
    bas: float
    bit: float
    kod: str


class KonusmaciDegisimi(Model):
    zaman: float
    onceki: str
    sonraki: str


class DalgaVerisi(Model):
    noktalar: list[tuple[float, float]]
    adim_sn: float


class AsamaSureleri(Model):
    okuma: float
    vad: float
    oznitelik: float
    kumeleme: float


class BenzerlikMatrisi(Model):
    kodlar: list[str]
    matris: list[list[float]]


class GommeNoktasi(Model):
    x: float
    y: float
    kod: str
    bas: float
    bit: float


class DegerlendirmeMetrikleri(Model):
    der: float
    jer: float
    f1: float
    kacirilan: float      # sn
    yanlis_alarm: float   # sn
    karisiklik: float     # sn


class TeknikDetaylar(Model):
    yontem: str
    esik: float
    cihaz: str
    asama_sureleri: AsamaSureleri
    vad_bolgeleri: list[tuple[float, float]]
    benzerlik: BenzerlikMatrisi
    gomme_haritasi: list[GommeNoktasi]
    metrikler: DegerlendirmeMetrikleri | None
    referans: list[Segment] | None
    rttm: str


class Sonuc(Model):
    id: str
    dosya_adi: str
    sure_sn: float
    islem_sn: float
    ozet: OzetBilgisi
    konusmacilar: list[KonusmaciBilgisi]
    segmentler: list[Segment]
    degisimler: list[KonusmaciDegisimi]
    dalga: DalgaVerisi
    teknik: TeknikDetaylar


# --- İstekler ---

class YenidenAnalizIstegi(Model):
    konusmaci_sayisi: int | None = None
    esik: float | None = None
