"""src/api/sonuc.py: dalga zarfı, PCA, sonuç üretimi, dışa aktarma (numpy; model gerekmez)."""
import numpy as np
import pytest

pytest.importorskip("pydantic")
from api_yardimci import BOLGELER, vektorler_uret
from src.api import sonuc as sn
from src.api.modeller import Sonuc

SEGMENTLER = [(0.0, 3.0, "spk00"), (3.5, 7.0, "spk01")]


def test_dalga_zarfi_min_max_dogru():
    ses = np.concatenate([np.full(1000, 0.5), np.full(1000, -0.25)]).astype(np.float32)
    noktalar, adim = sn.dalga_zarfi(ses, 1000, nokta=4)
    assert noktalar == [(0.5, 0.5), (0.5, 0.5), (-0.25, -0.25), (-0.25, -0.25)]
    assert adim == pytest.approx(0.5)


def test_dalga_zarfi_nokta_sayisi_ve_kisa_ses():
    ses = np.sin(np.linspace(0, 100, 16000 * 30)).astype(np.float32)
    noktalar, adim = sn.dalga_zarfi(ses, 16000)
    assert len(noktalar) == sn.DALGA_NOKTA and adim * len(noktalar) == pytest.approx(30.0, rel=1e-3)
    assert all(lo <= hi for lo, hi in noktalar) and max(h for _, h in noktalar) == pytest.approx(1.0, abs=1e-3)
    kisa, _ = sn.dalga_zarfi(np.arange(10, dtype=np.float32), 16000)
    assert len(kisa) == 10
    assert sn.dalga_zarfi(np.zeros(0, np.float32), 16000) == ([], 0.0)


def test_pca_belirlenimci_ve_olcekli():
    _, X = vektorler_uret()
    a, b = sn.pca_2b(X), sn.pca_2b(X.copy())
    assert a.shape == (len(X), 2) and np.array_equal(a, b)
    assert np.max(np.abs(a)) == pytest.approx(1.0)
    ilk = a[:, 0]
    assert abs(ilk[: len(ilk) // 2].mean() - ilk[len(ilk) // 2:].mean()) > 0.5  # iki konuşmacı ayrışır


def test_pca_kenar_durumlari():
    assert sn.pca_2b(np.zeros((0, 192))).shape == (0, 2)
    assert np.array_equal(sn.pca_2b(np.ones((5, 192))), np.zeros((5, 2)))  # sıfır varyans
    assert sn.pca_2b(np.ones((1, 192))).shape == (1, 2)
    assert sn.pca_2b(np.random.default_rng(0).normal(size=(10, 1))).shape == (10, 2)


def test_gomme_haritasi_en_cok_1500_ve_kodlar():
    rng = np.random.default_rng(1)
    pencereler = [(i * 0.75, i * 0.75 + 1.5) for i in range(4000)]
    segmentler = [(0.0, 1500.0, "spk00"), (1500.0, 3002.0, "spk01")]
    harita = sn.gomme_haritasi(pencereler, rng.normal(size=(4000, 192)).astype(np.float32), segmentler)
    assert len(harita) == sn.HARITA_EN_COK
    assert {p.kod for p in harita} == {"spk00", "spk01"}
    assert harita == sorted(harita, key=lambda p: p.bas)
    assert sn.gomme_haritasi([], None, segmentler) == [] and sn.gomme_haritasi(pencereler[:3], None, segmentler) == []


def _olustur(**ek):
    pencereler, X = vektorler_uret()
    ses = np.zeros(16000 * 8, np.float32)
    ayar = dict(kimlik="a" * 32, dosya_adi="x.wav", ses_sn=8.0, islem_sn=1.234, segmentler=SEGMENTLER, ses=ses,
                sr=16000, bolgeler=BOLGELER, pencereler=pencereler, X=X,
                sureler={"okuma": 1, "vad": 2, "oznitelik": 3, "kumeleme": 4}, esik=None, yontem="ecapa",
                cihaz="cpu")
    ayar.update(ek)
    return sn.sonuc_olustur(**ayar)


def test_sonuc_olustur_alanlar_ve_ilerleme():
    adimlar = []
    s = _olustur(ilerleme=lambda o, m: adimlar.append((o, m)))
    assert isinstance(s, Sonuc)
    assert [o for o, _ in adimlar] == sorted(o for o, _ in adimlar) and adimlar[0] == (0.0, "Sonuç hazırlanıyor")
    assert adimlar[-1][0] == 1.0
    assert s.teknik.esik == pytest.approx(0.79346)  # esik None -> yöntemin varsayılanı
    assert s.konusmacilar[0].en_uzun == (3.5, 7.0) and s.konusmacilar[0].kod == "spk01"  # 3,5 sn > 3 sn
    assert s.konusmacilar[0].toplam_sn == 3.5 and s.konusmacilar[0].pay == pytest.approx(3.5 / 6.5, abs=1e-4)
    Sonuc.model_validate_json(s.model_dump_json())  # JSON'a yazılabilir (NaN yok)


def test_tek_konusmaci_ve_bos_sonuc():
    tek = _olustur(segmentler=[(0.0, 3.0, "spk00")], X=None, pencereler=[])
    assert tek.ozet.degisim_sayisi == 0 and tek.teknik.benzerlik.kodlar == ["spk00"]
    assert tek.teknik.benzerlik.matris == [[1.0]] and tek.teknik.gomme_haritasi == []
    bos = _olustur(segmentler=[], X=None, pencereler=[], bolgeler=[])
    assert bos.konusmacilar == [] and bos.ozet.cumle == "Kayıtta konuşma bulunamadı."
    assert bos.teknik.benzerlik.kodlar == [] and bos.teknik.rttm == ""
    Sonuc.model_validate_json(bos.model_dump_json())


def test_referansta_konusma_yoksa_metrik_null():
    s = _olustur(referans=[])
    assert s.teknik.referans == [] and s.teknik.metrikler is None  # DER/JER tanımsız (NaN) -> null


def test_metrik_birimleri():
    ref = [(0.0, 3.0, "A"), (3.5, 6.0, "B")]  # sistem 6-7 sn'de fazladan konuşuyor
    m = _olustur(referans=ref).teknik.metrikler
    assert m.yanlis_alarm == pytest.approx(1.0, abs=0.6) and 0 < m.der < 1 and m.kacirilan >= 0


def test_adlari_uygula_ve_ayikla():
    s = _olustur()
    assert sn.adlari_ayikla({"spk00": " Ali  Veli " + "x" * 80, "yok": "y"}, {"spk00", "spk01"}) == {
        "spk00": "Ali Veli " + "x" * 31}
    with pytest.raises(ValueError):
        sn.adlari_ayikla({"spk00": 3}, {"spk00"})
    yeni = sn.adlari_uygula(s, {"spk01": "Ali"})  # spk01 en çok konuşan
    assert {k.kod: k.ad for k in yeni.konusmacilar} == {"spk01": "Ali", "spk00": "Konuşmacı 2"}
    assert "Ali" in yeni.ozet.cumle and s.konusmacilar[0].ad != "Ali"  # özgün nesne değişmez


def test_disari_bicimleri():
    s = _olustur(dosya_adi="Toplantı kaydı.wav")
    assert sn.dosya_kimligi("Toplantı kaydı.wav") == "Toplant_kayd"
    rttm = sn.rttm_metni(SEGMENTLER, "kayit", {"spk00": "Ayşe Hanım"})
    assert rttm.splitlines() == [
        "SPEAKER kayit 1 0.000 3.000 <NA> <NA> Ayşe_Hanım <NA> <NA>",
        "SPEAKER kayit 1 3.500 3.500 <NA> <NA> spk01 <NA> <NA>"]
    assert s.teknik.rttm.splitlines()[0].startswith("SPEAKER Toplant_kayd 1 0.000 3.000")
    csv = sn.csv_metni(s)
    assert csv.startswith("﻿baslangic,bitis,sure,konusmaci_kod,konusmaci_ad\n")
    assert csv.splitlines()[1] == "0.000,3.000,3.000,spk00,Konuşmacı 2"
    assert sn.guvenli_ad("../../a b") == "a_b" and sn.guvenli_ad("...") == "ses"
