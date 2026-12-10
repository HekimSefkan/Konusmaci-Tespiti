"""src/varsayilanlar.json ve src/varsayilanlar.py testleri (yalnızca standart kütüphane + numpy)."""
import json

import pytest

from src import kumeleme, varsayilanlar


def test_dosya_bicimi():
    with open(varsayilanlar.DOSYA, encoding="utf-8") as f:
        veri = json.load(f)
    assert {"kaynak", "tarih", "esik", "mfcc_olcek"} <= set(veri)
    assert set(veri["esik"]) == {"mfcc", "ecapa"}
    assert veri["e5_esik"] == pytest.approx(0.70) and veri["e5_esik_kaynak"] == "Hafta 5, eğitim yarısı"


def test_ayarlanmis_esikler():
    # Hafta 4, VoxConverse dev eğitim yarısı eşik taraması
    assert varsayilanlar.esik("mfcc") == pytest.approx(0.77122)
    assert varsayilanlar.esik("ecapa") == pytest.approx(0.79346)
    assert kumeleme.VARSAYILAN_ESIK == varsayilanlar.esik("ecapa")
    with pytest.raises(ValueError):
        varsayilanlar.esik("xvector")


def test_mfcc_olcegi():
    # Hafta 4 eğitim yarısı: 42520 MFCC penceresinden (defter 10. bölüm "REPO SABİTLERİ")
    olcek = varsayilanlar.mfcc_olcek()
    assert olcek is not None
    assert len(olcek["ortalama"]) == 26 and len(olcek["std"]) == 26
    assert all(isinstance(v, float) for v in olcek["ortalama"] + olcek["std"])
    assert all(s > 0 for s in olcek["std"])
    assert olcek["pencere_sayisi"] == 42520
    assert olcek["ortalama"][0] == pytest.approx(107.267103) and olcek["std"][-1] == pytest.approx(1.765113)


def test_kaynak_ve_tarih():
    veri = varsayilanlar.yukle()
    assert veri["tarih"] == "2026-10-27T13:58:49"
    assert "egitim.txt" in veri["kaynak"] and "not" not in veri


def test_bozuk_dosya_reddedilir(tmp_path, monkeypatch):
    yol = tmp_path / "v.json"
    yol.write_text(json.dumps({"esik": {"mfcc": 0.7}, "mfcc_olcek": None}), encoding="utf-8")
    monkeypatch.setattr(varsayilanlar, "DOSYA", str(yol))
    monkeypatch.setattr(varsayilanlar, "_veri", None)
    with pytest.raises(ValueError, match="ecapa"):
        varsayilanlar.yukle()
    yol.write_text(json.dumps({"esik": {"mfcc": 0.7, "ecapa": 0.8},
                               "mfcc_olcek": {"ortalama": [0] * 26, "std": [1] * 25}}), encoding="utf-8")
    monkeypatch.setattr(varsayilanlar, "_veri", None)
    with pytest.raises(ValueError, match="mfcc_olcek"):
        varsayilanlar.yukle()


def test_secilen_hat_ve_eski_e4():
    # Hafta 9: dev eğitim yarısında seçilen E4+E8+E7; eski davranış hat_e4
    veri = varsayilanlar.yukle()
    assert veri["hat"]["tarih"] == "2026-12-10" and "eğitim yarısı" in veri["hat"]["kaynak"]
    assert varsayilanlar.hat() == {"ad": "E4+E8+E7", "silero_esik": 0.4, "min_sessizlik_ms": 300,
                                   "min_destek_pencere": 4, "sinir_iyilestirme": True}
    assert varsayilanlar.hat(e4=True) == {"ad": "E4", "silero_esik": 0.5, "min_sessizlik_ms": 300,
                                          "min_destek_pencere": 0, "sinir_iyilestirme": False}
    varsayilanlar.hat()["min_destek_pencere"] = 99  # kopya: dosya değişmez
    assert varsayilanlar.hat()["min_destek_pencere"] == 4


def test_e4_profili_vad_varsayilanlariyla_ayni():
    from src import vad

    e4 = varsayilanlar.hat(e4=True)
    assert (e4["silero_esik"], e4["min_sessizlik_ms"]) == (vad.SILERO_ESIK, vad.MIN_SESSIZLIK_MS)


def test_bozuk_hat_blogu_reddedilir(tmp_path, monkeypatch):
    veri = json.loads(open(varsayilanlar.DOSYA, encoding="utf-8").read())
    for degistir, mesaj in ((lambda v: v.pop("hat"), "hat"), (lambda v: v["hat"].update(silero_esik=1.5), "silero_esik"),
                            (lambda v: v["hat_e4"].update(min_destek_pencere=-1), "min_destek_pencere"),
                            (lambda v: v["hat"].update(sinir_iyilestirme=1), "sinir_iyilestirme")):
        v = json.loads(json.dumps(veri))
        degistir(v)
        yol = tmp_path / "v.json"
        yol.write_text(json.dumps(v), encoding="utf-8")
        monkeypatch.setattr(varsayilanlar, "DOSYA", str(yol))
        monkeypatch.setattr(varsayilanlar, "_veri", None)
        with pytest.raises(ValueError, match=mesaj):
            varsayilanlar.yukle()
