"""Örnek ses uçları: GET /api/ornekler ve ornek_kimlik ile analiz (yol kaçışı denemeleri dahil)."""
import os

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient

from api_yardimci import SahteHat, olaylari_oku, wav_baytlari
from src.api import ornekler
from src.api.modeller import Sonuc
from src.api.uygulama import create_app

REFERANSLI = "sldwj_000.0-090.0"  # data/sample/sldwj_000.0-090.0.rttm depoda var


@pytest.fixture
def ornek_dizini(tmp_path):
    d = tmp_path / "ornek"
    d.mkdir()
    (d / f"{REFERANSLI}.wav").write_bytes(wav_baytlari(2.0))
    (d / "referanssiz-kayit.wav").write_bytes(wav_baytlari(1.0))
    (d / "notlar.txt").write_text("ses değil", encoding="utf-8")
    (d / "gecersiz ad.wav").write_bytes(wav_baytlari(1.0))  # boşluklu ad desene uymaz: listelenmez
    (d / "bozuk.wav").write_bytes(b"RIFFxxxx")  # süresi okunamaz: listelenmez
    (d / "alt").mkdir()
    (d / "alt" / "gizli.wav").write_bytes(wav_baytlari(1.0))  # alt klasörler taranmaz
    (tmp_path / "disarida.wav").write_bytes(wav_baytlari(1.0))
    return d


@pytest.fixture
def istemci(tmp_path, ornek_dizini):
    hat = SahteHat()
    app = create_app(hat=hat, isinma=None, sifre=None, cors_kaynaklari=[], ornek_dizini=str(ornek_dizini),
                     kok_dizin=str(tmp_path / "api"))
    with TestClient(app) as c:
        c.hat = hat
        yield c


def test_ornek_listesi(istemci):
    liste = istemci.get("/api/ornekler").json()
    assert [o["kimlik"] for o in liste] == ["referanssiz-kayit", REFERANSLI]
    by = {o["kimlik"]: o for o in liste}
    assert set(by[REFERANSLI]) == {"kimlik", "ad", "sure_sn", "referansli"}
    assert by[REFERANSLI]["referansli"] is True and by["referanssiz-kayit"]["referansli"] is False
    assert by[REFERANSLI]["sure_sn"] == pytest.approx(2.0, abs=0.01)
    assert by[REFERANSLI]["ad"] == f"{REFERANSLI}.wav"


def test_ornek_dizini_yoksa_bos_liste(tmp_path):
    for dizin in (None, str(tmp_path / "yok")):
        app = create_app(hat=SahteHat(), isinma=None, sifre=None, cors_kaynaklari=[], ornek_dizini=dizin,
                         kok_dizin=str(tmp_path / "api"))
        with TestClient(app) as c:
            assert c.get("/api/ornekler").json() == []
            r = c.post("/api/analizler", data={"ornek_kimlik": "x"})
            assert r.status_code == 404 and r.json()["hata"]["kod"] == "ORNEK_YOK"


def test_ortam_degiskeni_okunur(tmp_path, ornek_dizini, monkeypatch):
    monkeypatch.delenv("KT_ORNEK_DIZIN", raising=False)
    assert ornekler.ornek_dizini() is None
    monkeypatch.setenv("KT_ORNEK_DIZIN", str(ornek_dizini))
    assert ornekler.ornek_dizini() == os.path.realpath(ornek_dizini)
    app = create_app(hat=SahteHat(), isinma=None, sifre=None, cors_kaynaklari=[], kok_dizin=str(tmp_path / "a"))
    with TestClient(app) as c:
        assert len(c.get("/api/ornekler").json()) == 2
    monkeypatch.setenv("KT_ORNEK_DIZIN", str(tmp_path / "yok"))
    assert ornekler.ornek_dizini() is None


def test_ornekle_analiz_referansi_otomatik_kullanilir(istemci):
    r = istemci.post("/api/analizler", data={"ornek_kimlik": REFERANSLI})
    assert r.status_code == 202
    kimlik = r.json()["id"]
    assert olaylari_oku(istemci, kimlik)[-1][0] == "tamam"
    s = Sonuc.model_validate(istemci.get(f"/api/analizler/{kimlik}").json())
    assert s.dosya_adi == f"{REFERANSLI}.wav"
    assert s.teknik.referans and s.teknik.metrikler is not None  # data/sample/<ad>.rttm kullanıldı
    assert istemci.get(f"/api/analizler/{kimlik}/ses").status_code == 200


def test_referanssiz_ornekte_metrik_yok(istemci):
    kimlik = istemci.post("/api/analizler", data={"ornek_kimlik": "referanssiz-kayit"}).json()["id"]
    olaylari_oku(istemci, kimlik)
    s = Sonuc.model_validate(istemci.get(f"/api/analizler/{kimlik}").json())
    assert s.teknik.referans is None and s.teknik.metrikler is None


def test_ornek_ve_dosya_tam_olarak_biri(istemci):
    r = istemci.post("/api/analizler", data={"ornek_kimlik": REFERANSLI},
                     files={"dosya": ("a.wav", wav_baytlari(), "audio/wav")})
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "DOSYA_VE_ORNEK"
    r = istemci.post("/api/analizler", data={"ornek_kimlik": "  "})
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "DOSYA_EKSIK"
    assert istemci.hat.cagri == 0


def test_yuklenen_referans_otomatik_referansi_ezer(istemci):
    rttm = b"SPEAKER x 1 0.000 7.000 <NA> <NA> Z <NA> <NA>\n"
    r = istemci.post("/api/analizler", data={"ornek_kimlik": REFERANSLI},
                     files={"referans": ("r.rttm", rttm, "text/plain")})
    kimlik = r.json()["id"]
    olaylari_oku(istemci, kimlik)
    s = Sonuc.model_validate(istemci.get(f"/api/analizler/{kimlik}").json())
    assert [x.kod for x in s.teknik.referans] == ["Z"]


YOL_KACISLARI = [
    "../disarida", "..", "...", ".", "../ornek/" + REFERANSLI, "alt/gizli", "alt\\gizli", "/etc/passwd",
    "C:\\Windows\\win", "C:/Windows/win", "%2e%2e/disarida", "..%2fdisarida", "a/../" + REFERANSLI,
    REFERANSLI + "\x00", REFERANSLI + ".wav", "gizli", "disarida", "gecersiz ad", "notlar",
    "ref\u00e9rans", "x" * 5000,
]


@pytest.mark.parametrize("kimlik", YOL_KACISLARI)
def test_yol_kacisi_reddedilir(istemci, kimlik):
    r = istemci.post("/api/analizler", data={"ornek_kimlik": kimlik})
    assert r.status_code in (400, 404), (kimlik, r.status_code)
    assert r.json()["hata"]["kod"] in ("ORNEK_GECERSIZ", "ORNEK_YOK")
    assert istemci.hat.cagri == 0


def test_coz_yalniz_taranan_dosyalari_bilir(ornek_dizini):
    depo = ornekler.OrnekDeposu(str(ornek_dizini))
    yol, ref = depo.coz(REFERANSLI)
    assert os.path.dirname(yol) == os.path.realpath(ornek_dizini) and ref and ref.endswith(f"{REFERANSLI}.rttm")
    assert depo.coz("referanssiz-kayit")[1] is None
    for kotu in ("", ".", "..", "a/b", "a\\b", "..\\x", "\x00", None, 5):
        with pytest.raises(Exception) as e:
            depo.coz(kotu)
        assert getattr(e.value, "kod", "") in ("ORNEK_GECERSIZ", "ORNEK_YOK")


def test_sembolik_baglanti_dizin_disina_cikamaz(tmp_path, ornek_dizini):
    try:
        os.symlink(tmp_path / "disarida.wav", ornek_dizini / "kacak.wav")
    except (OSError, NotImplementedError):
        pytest.skip("sembolik bağlantı oluşturulamadı (izin yok)")
    depo = ornekler.OrnekDeposu(str(ornek_dizini))
    assert "kacak" not in [o.kimlik for o in depo.liste()]
    with pytest.raises(Exception) as e:
        depo.coz("kacak")
    assert e.value.kod == "ORNEK_YOK"


def test_ayni_adli_dosyalarda_wav_onceliklidir(tmp_path):
    d = tmp_path / "o"
    d.mkdir()
    (d / "ses.wav").write_bytes(wav_baytlari(1.0))
    (d / "ses.mp3").write_bytes(b"x")
    depo = ornekler.OrnekDeposu(str(d))
    assert depo.coz("ses")[0].endswith("ses.wav")
    assert [o.kimlik for o in depo.liste()] == ["ses"]


def test_demo_kilidi_ornekleri_de_korur(tmp_path, ornek_dizini):
    app = create_app(hat=SahteHat(), isinma=None, sifre="s", cors_kaynaklari=[], ornek_dizini=str(ornek_dizini),
                     kok_dizin=str(tmp_path / "api"))
    with TestClient(app) as c:
        assert c.get("/api/ornekler").status_code == 401
        assert c.post("/api/analizler", data={"ornek_kimlik": REFERANSLI}).status_code == 401
