"""main._hat_ayrintili'nin isteğe bağlı ilerleme geri çağrısı (modelsiz, sahte hat bileşenleriyle)."""
import contextlib
import inspect
import math

import numpy as np
import pytest

from src import kumeleme, main as ana, oznitelik, ses_girdi, vad


@pytest.fixture
def sahte(monkeypatch):
    kayit = {"vektorler_cagri": [], "bolgeler": [(0.0, 120.0)]}

    monkeypatch.setattr(ses_girdi, "ses_yukle", lambda yol, maks=None: (np.zeros(16000 * 60, np.float32), 16000))
    monkeypatch.setattr(vad, "konusma_bolgeleri", lambda ses, sr: list(kayit["bolgeler"]))

    def vektorler(ses, sr, pencereler, yontem):
        kayit["vektorler_cagri"].append((len(pencereler), yontem))
        taban = np.array([a for a, _ in pencereler], dtype=np.float32)[:, None]
        return np.repeat(taban, oznitelik.BOYUT[yontem], axis=1)

    monkeypatch.setattr(oznitelik, "vektorler", vektorler)
    monkeypatch.setattr(kumeleme, "kumele", lambda X, k=None, e=None: np.zeros(len(X), dtype=int))
    return kayit


def topla():
    olaylar = []

    def ilerleme(ad, oran, metin, **ek):
        olaylar.append((ad, oran, metin, ek))

    return olaylar, ilerleme


def test_asama_sirasi_ve_oranlar(sahte):
    olaylar, ilerleme = topla()
    ana._hat_ayrintili("x.wav", ilerleme=ilerleme)
    adlar = list(dict.fromkeys(a for a, *_ in olaylar))
    assert adlar == ["okuma", "vad", "oznitelik", "kumeleme"]
    for ad in adlar:
        oranlar = [o for a, o, *_ in olaylar if a == ad]
        assert oranlar == sorted(oranlar) and oranlar[0] == 0.0 and oranlar[-1] == 1.0
        assert all(0.0 <= o <= 1.0 for o in oranlar)
    assert all(isinstance(m, str) and m for _, _, m, _ in olaylar)


def test_vad_bitince_bolgeler_ek_olarak_gelir(sahte):
    olaylar, ilerleme = topla()
    ana._hat_ayrintili("x.wav", ilerleme=ilerleme)
    vad_ekleri = [ek for a, o, _, ek in olaylar if a == "vad"]
    assert vad_ekleri[0] == {} and vad_ekleri[-1] == {"bolgeler": [(0.0, 120.0)]}
    assert all(ek == {} for a, _, _, ek in olaylar if a != "vad")


def test_ecapa_dilimler_halinde_ve_her_dilimde_bildirir(sahte):
    olaylar, ilerleme = topla()
    r = ana._hat_ayrintili("x.wav", ilerleme=ilerleme)
    n = len(r["pencereler"])
    assert n > 2 * ana.ECAPA_ILERLEME_DILIMI
    dilimler = math.ceil(n / ana.ECAPA_ILERLEME_DILIMI)
    assert [c for c, _ in sahte["vektorler_cagri"]] == [ana.ECAPA_ILERLEME_DILIMI] * (dilimler - 1) + [
        n - (dilimler - 1) * ana.ECAPA_ILERLEME_DILIMI]
    oznitelik_oranlari = [o for a, o, *_ in olaylar if a == "oznitelik"]
    assert len(oznitelik_oranlari) == dilimler + 1  # başlangıç + her dilim
    assert oznitelik_oranlari[-1] == 1.0
    assert r["X"].shape == (n, 192)
    beklenen = np.repeat(np.array([a for a, _ in r["pencereler"]], dtype=np.float32)[:, None], 192, axis=1)
    assert np.array_equal(r["X"], beklenen)  # dilimler sırayla birleşir


def test_ilerleme_yokken_tek_cagri_ve_ayni_sonuc(sahte):
    r_yok = ana._hat_ayrintili("x.wav")
    assert len(sahte["vektorler_cagri"]) == 1 and sahte["vektorler_cagri"][0][0] == len(r_yok["pencereler"])
    sahte["vektorler_cagri"].clear()
    _, ilerleme = topla()
    r_var = ana._hat_ayrintili("x.wav", ilerleme=ilerleme)
    assert r_yok["segmentler"] == r_var["segmentler"] and np.array_equal(r_yok["X"], r_var["X"])
    assert set(r_yok) == set(r_var)


def test_mfcc_tek_cagri(sahte, monkeypatch):
    from src import varsayilanlar
    monkeypatch.setattr(varsayilanlar, "mfcc_olcek", lambda: None)
    olaylar, ilerleme = topla()
    with pytest.warns(UserWarning):
        ana._hat_ayrintili("x.wav", yontem="mfcc", ilerleme=ilerleme)
    assert len(sahte["vektorler_cagri"]) == 1
    assert [o for a, o, *_ in olaylar if a == "oznitelik"][-1] == 1.0


def test_kisa_ve_sessiz_kayitta_oznitelik_atlanir_ama_bildirilir(sahte):
    for bolgeler in ([(1.0, 2.0)], []):
        sahte["bolgeler"] = bolgeler
        sahte["vektorler_cagri"].clear()
        olaylar, ilerleme = topla()
        with pytest.warns(UserWarning) if bolgeler else contextlib.nullcontext():
            r = ana._hat_ayrintili("x.wav", ilerleme=ilerleme)
        assert sahte["vektorler_cagri"] == [] and r["X"] is None
        assert list(dict.fromkeys(a for a, *_ in olaylar)) == ["okuma", "vad", "oznitelik", "kumeleme"]
        assert [o for a, o, *_ in olaylar if a == "oznitelik"] == [1.0]


def test_acik_imza_degismedi():
    assert list(inspect.signature(ana.hat_ayrintili).parameters) == [
        "girdi", "yontem", "konusmaci_sayisi", "esik", "maks_sure_sn"]
    p = inspect.signature(ana._hat_ayrintili).parameters["ilerleme"]
    assert p.default is None
