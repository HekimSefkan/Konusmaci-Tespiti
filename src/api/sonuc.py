"""Hat çıktısından API sonucunun (modeller.Sonuc) üretimi. Yalnızca numpy; yeni bağımlılık yok.

Dalga zarfı ve gömme haritası (PCA) numpy ile hesaplanır. Segmentler ``main``'den, metrikler
``degerlendirme._segmentleri_degerlendir``'den, benzerlik ``arayuz.konusmaci_benzerligi``'nden gelir.
"""
import csv
import io
import math
import re
from bisect import bisect_right

import numpy as np

from .. import arayuz, cikti, degerlendirme, gorsel, varsayilanlar
from .modeller import (AsamaSureleri, BenzerlikMatrisi, DalgaVerisi, DegerlendirmeMetrikleri, GommeNoktasi,
                       KonusmaciBilgisi, KonusmaciDegisimi, OzetBilgisi, Segment, Sonuc, TeknikDetaylar)

DALGA_NOKTA = 2000
HARITA_EN_COK = 1500
COLLAR = 0.5
TOLERANS_SN = 0.5


def _yuvarla(x: float, n: int = 3) -> float:
    return round(float(x), n)


def dalga_zarfi(ses, sr: int, nokta: int = DALGA_NOKTA) -> tuple[list[tuple[float, float]], float]:
    """Sesi eşit uzunlukta ``nokta`` kutuya böler; her kutunun (min, max) değerini döndürür.

    Dönüş: (noktalar, adim_sn). Ses ``nokta`` örnekten kısaysa kutu sayısı örnek sayısına iner;
    boş sesde ([], 0.0).
    """
    ses = np.asarray(ses, dtype=np.float32)
    n = ses.size
    if n == 0 or sr <= 0:
        return [], 0.0
    k = min(nokta, n)
    sinirlar = np.linspace(0, n, k + 1).astype(np.int64)[:-1]  # artan, k <= n olduğundan tekrarsız
    alt = np.minimum.reduceat(ses, sinirlar)
    ust = np.maximum.reduceat(ses, sinirlar)
    noktalar = [(_yuvarla(a, 4), _yuvarla(b, 4)) for a, b in zip(alt, ust)]
    return noktalar, _yuvarla(n / sr / k, 6)


def pca_2b(X) -> np.ndarray:
    """Satırları L2 normalize edilmiş X'in ilk iki ana bileşene izdüşümü, (N, 2), ±1'e ölçeklenmiş.

    Belirlenimcidir: bileşen işaretleri sabitlenir (en büyük mutlak katsayı pozitif).
    Tek boyutlu veya sıfır varyanslı girdide eksik bileşenler 0 olur.
    """
    X = np.asarray(X, dtype=np.float64)
    if X.ndim != 2 or X.shape[0] == 0:
        return np.zeros((0, 2))
    n = np.linalg.norm(X, axis=1, keepdims=True)
    U = X / np.where(n == 0, 1.0, n)
    U = U - U.mean(axis=0, keepdims=True)
    sonuc = np.zeros((U.shape[0], 2))
    if U.shape[0] > 1 and U.shape[1] > 0:
        degerler, vektorler = np.linalg.eigh(U.T @ U)  # artan sırada
        for j in range(min(2, U.shape[1])):
            v = vektorler[:, -1 - j]
            if degerler[-1 - j] <= 1e-12:
                continue
            if v[np.argmax(np.abs(v))] < 0:
                v = -v
            sonuc[:, j] = U @ v
    tepe = float(np.max(np.abs(sonuc))) if sonuc.size else 0.0
    return sonuc / tepe if tepe > 0 else sonuc


def gomme_haritasi(pencereler, X, segmentler, en_cok: int = HARITA_EN_COK) -> list[GommeNoktasi]:
    """Pencere gömmelerinin PCA ile 2B haritası (en çok ``en_cok`` nokta, eşit aralıklı örneklenir)."""
    if X is None or not len(pencereler) or not segmentler:
        return []
    xy = pca_2b(X)
    idx = np.arange(len(pencereler))
    if len(idx) > en_cok:
        idx = np.unique(np.linspace(0, len(pencereler) - 1, en_cok).round().astype(int))
    sirali = sorted(segmentler)
    baslar = [a for a, _, _ in sirali]
    noktalar = []
    for i in idx:
        a, b = pencereler[i]
        j = min(max(bisect_right(baslar, (a + b) / 2) - 1, 0), len(sirali) - 1)
        noktalar.append(GommeNoktasi(x=_yuvarla(xy[i, 0], 4), y=_yuvarla(xy[i, 1], 4), kod=sirali[j][2],
                                     bas=_yuvarla(a), bit=_yuvarla(b)))
    return noktalar


def benzerlik(pencereler, X, segmentler) -> BenzerlikMatrisi:
    """Konuşmacı benzerlik matrisi. 2'den az konuşmacıda tek konuşmacı için [[1]], hiç yoksa boş."""
    sonuc = arayuz.konusmaci_benzerligi(pencereler, X, segmentler)
    if sonuc:
        return BenzerlikMatrisi(kodlar=list(sonuc["etiketler"]), matris=sonuc["matris"])
    kodlar = sorted({e for *_, e in segmentler})
    if len(kodlar) == 1:
        return BenzerlikMatrisi(kodlar=kodlar, matris=[[1.0]])
    return BenzerlikMatrisi(kodlar=[], matris=[])


def _metrikler(referans, segmentler) -> DegerlendirmeMetrikleri | None:
    if referans is None:
        return None
    m = degerlendirme._segmentleri_degerlendir(referans, segmentler, COLLAR, TOLERANS_SN)
    if math.isnan(m["der"]) or math.isnan(m["jer"]):  # referansta konuşma yok: DER/JER tanımsız
        return None
    return DegerlendirmeMetrikleri(der=m["der"], jer=m["jer"], f1=m["f1"], kacirilan=m["kacirilan_sn"],
                                   yanlis_alarm=m["yanlis_alarm_sn"], karisiklik=m["karisiklik_sn"])


def konusmaci_toplamlari(segmentler) -> dict[str, dict]:
    """{kod: {"toplam": sn, "en_uzun": (bas, bit)}}."""
    sonuc: dict[str, dict] = {}
    for a, b, e in segmentler:
        k = sonuc.setdefault(e, {"toplam": 0.0, "en_uzun": (a, b)})
        k["toplam"] += b - a
        if b - a > k["en_uzun"][1] - k["en_uzun"][0]:
            k["en_uzun"] = (a, b)
    return sonuc


def degisimler(segmentler) -> list[KonusmaciDegisimi]:
    return [KonusmaciDegisimi(zaman=_yuvarla(z), onceki=o, sonraki=s)
            for z, o, s in arayuz.degisim_ciftleri(segmentler)]


def sonuc_olustur(*, kimlik: str, dosya_adi: str, ses_sn: float, islem_sn: float, segmentler, ses, sr: int,
                  bolgeler, pencereler, X, sureler: dict, esik, yontem: str, cihaz: str, referans=None,
                  ozel_adlar: dict | None = None, dalga: tuple | None = None, ilerleme=None) -> Sonuc:
    """Hat çıktısından ``Sonuc`` kurar.

    ``dalga`` (noktalar, adim_sn) verilirse yeniden hesaplanmaz (/yeniden'de hızlıdır).
    ``ilerleme(oran, metin)``: sonuç hazırlama alt adımları (oran 0-1).
    """
    def adim(oran, metin):
        if ilerleme is not None:
            ilerleme(oran, metin)

    segmentler = sorted(((float(a), float(b), e) for a, b, e in segmentler), key=lambda s: (s[0], s[1]))
    adim(0.0, "Sonuç hazırlanıyor")
    adlar = arayuz.konusmaci_adlari(segmentler, True, ozel_adlar or {})
    toplamlar = konusmaci_toplamlari(segmentler)
    toplam_konusma = sum(v["toplam"] for v in toplamlar.values())
    renkler = gorsel.renk_haritasi(toplamlar)
    konusmacilar = [
        KonusmaciBilgisi(kod=e, ad=adlar[e], renk=renkler[e], toplam_sn=_yuvarla(v["toplam"]),
                         pay=_yuvarla(v["toplam"] / toplam_konusma if toplam_konusma else 0.0, 4),
                         en_uzun=(_yuvarla(v["en_uzun"][0]), _yuvarla(v["en_uzun"][1])))
        for e, v in sorted(toplamlar.items(), key=lambda kv: (-kv[1]["toplam"], kv[0]))
    ]
    degisim = degisimler(segmentler)
    adim(0.3, "Dalga biçimi hazırlanıyor")
    noktalar, adim_sn = dalga if dalga is not None else dalga_zarfi(ses, sr)
    adim(0.6, "Gömme haritası hazırlanıyor")
    harita = gomme_haritasi(pencereler, X, segmentler)
    adim(0.8, "Benzerlik ve doğruluk ölçüleri hazırlanıyor")
    benz = benzerlik(pencereler, X, segmentler)
    metrikler = _metrikler(referans, segmentler)
    sonuc = Sonuc(
        id=kimlik, dosya_adi=dosya_adi, sure_sn=_yuvarla(ses_sn), islem_sn=_yuvarla(islem_sn),
        ozet=OzetBilgisi(cumle=arayuz.ozet_cumlesi(segmentler, adlar), konusmaci_sayisi=len(konusmacilar),
                         degisim_sayisi=len(degisim)),
        konusmacilar=konusmacilar,
        segmentler=[Segment(bas=_yuvarla(a), bit=_yuvarla(b), kod=e) for a, b, e in segmentler],
        degisimler=degisim,
        dalga=DalgaVerisi(noktalar=noktalar, adim_sn=adim_sn),
        teknik=TeknikDetaylar(
            yontem=yontem,
            esik=float(esik) if esik is not None else varsayilanlar.esik(yontem),
            cihaz=cihaz,
            asama_sureleri=AsamaSureleri(**{k: _yuvarla(float(sureler.get(k, 0.0)), 4)
                                            for k in ("okuma", "vad", "oznitelik", "kumeleme")}),
            vad_bolgeleri=[(_yuvarla(a), _yuvarla(b)) for a, b in bolgeler],
            benzerlik=benz, gomme_haritasi=harita, metrikler=metrikler,
            referans=[Segment(bas=_yuvarla(a), bit=_yuvarla(b), kod=e) for a, b, e in referans]
            if referans is not None else None,
            rttm=rttm_metni(segmentler, dosya_kimligi(dosya_adi)),
        ),
    )
    adim(1.0, "Sonuç hazırlandı")
    return sonuc


AD_EN_UZUN = 40


def adlari_ayikla(istek: dict, gecerli_kodlar) -> dict[str, str]:
    """İstek gövdesinden {kod: ad}: bilinmeyen kodlar atılır, adlar kırpılır (en çok 40 karakter).

    Hata: ValueError (ad metin değil).
    """
    sonuc = {}
    for kod, ad in istek.items():
        if not isinstance(ad, str):
            raise ValueError(f"'{kod}' için ad metin olmalı")
        if kod in gecerli_kodlar:
            sonuc[kod] = " ".join(ad.split())[:AD_EN_UZUN]
    return sonuc


def adlari_uygula(sonuc: Sonuc, ozel_adlar: dict[str, str]) -> Sonuc:
    """Özel konuşmacı adlarını sonuca yansıtır (yeniden analiz yapmadan): ad listesi ve özet cümlesi."""
    segmentler = [(s.bas, s.bit, s.kod) for s in sonuc.segmentler]
    adlar = arayuz.konusmaci_adlari(segmentler, True, ozel_adlar)
    return sonuc.model_copy(update={
        "konusmacilar": [k.model_copy(update={"ad": adlar.get(k.kod, k.ad)}) for k in sonuc.konusmacilar],
        "ozet": sonuc.ozet.model_copy(update={"cumle": arayuz.ozet_cumlesi(segmentler, adlar)}),
    })


# --- Dışa aktarma ---

def guvenli_ad(ad: str, varsayilan: str = "ses") -> str:
    """Dosya/RTTM kimliği için güvenli ad: yalnızca [A-Za-z0-9_.-], en çok 80 karakter."""
    ad = re.sub(r"[^A-Za-z0-9_.-]+", "_", ad).strip("._")[:80]
    return ad or varsayilan


def dosya_kimligi(dosya_adi: str) -> str:
    """RTTM dosya kimliği: uzantısız, güvenli ses dosyası adı."""
    return guvenli_ad(dosya_adi.rsplit(".", 1)[0] if "." in dosya_adi else dosya_adi)


def rttm_metni(segmentler, dosya_id: str, adlar: dict | None = None) -> str:
    """RTTM metni (cikti.rttm_yaz ile aynı biçim). ``adlar`` verilirse konuşmacı alanı boşluksuz ad olur."""
    dosya_id = guvenli_ad(dosya_id)
    satirlar = []
    for a, b, e in segmentler:
        a_ms, b_ms = cikti._ms(a), cikti._ms(b)
        etiket = re.sub(r"\s+", "_", (adlar or {}).get(e) or e)
        satirlar.append(f"SPEAKER {dosya_id} 1 {a_ms / 1000:.3f} {(b_ms - a_ms) / 1000:.3f} "
                        f"<NA> <NA> {etiket} <NA> <NA>\n")
    return "".join(satirlar)


def csv_metni(sonuc: Sonuc) -> str:
    """CSV (UTF-8 BOM'lu, Excel için): baslangic,bitis,sure,konusmaci_kod,konusmaci_ad."""
    adlar = {k.kod: k.ad for k in sonuc.konusmacilar}
    cikis = io.StringIO()
    w = csv.writer(cikis, lineterminator="\n")
    w.writerow(["baslangic", "bitis", "sure", "konusmaci_kod", "konusmaci_ad"])
    for s in sonuc.segmentler:
        w.writerow([f"{s.bas:.3f}", f"{s.bit:.3f}", f"{s.bit - s.bas:.3f}", s.kod, adlar.get(s.kod, s.kod)])
    return "﻿" + cikis.getvalue()


def disari_rttm(sonuc: Sonuc, ozel_adlar: dict | None) -> str:
    """İndirilen RTTM: özel ad verilmiş konuşmacılar adıyla, diğerleri koduyla."""
    return rttm_metni([(s.bas, s.bit, s.kod) for s in sonuc.segmentler], dosya_kimligi(sonuc.dosya_adi),
                      ozel_adlar or {})


def hata_metni(dosya_adi: str, hata: BaseException) -> str:
    """SSE ``hata`` olayı için düz metin (Markdown işaretleri atılmış) Türkçe mesaj."""
    return arayuz.hata_mesaji(dosya_adi, hata).replace("**", "").replace("\n\n", " ")
