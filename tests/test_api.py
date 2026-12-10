"""Web API testleri (FastAPI TestClient + sahte hat; model, GPU ve internet gerekmez)."""
import csv
import io
import threading
import time

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient

from api_yardimci import RTTM_REFERANS, SES_SN, SahteHat, olaylari_oku, wav_baytlari
from src.api import isleyici
from src.api.modeller import Sonuc
from src.api.uygulama import create_app

SIRA = ["hazirlik", "okuma", "vad", "oznitelik", "kumeleme"]


def _hat_ayarini_yakala(monkeypatch, yontem="ecapa", konusmaci_sayisi=None):
    from src import main as ana

    alinan = {}
    monkeypatch.setattr(ana, "_hat_ayrintili", lambda *a, **kw: alinan.update(kw, konum=a) or {})
    isleyici.varsayilan_hat("ses.wav", yontem, konusmaci_sayisi, None, None)
    return alinan


def test_api_varsayilan_secilen_yapilandirma(monkeypatch):
    monkeypatch.delenv("KT_HAT", raising=False)
    monkeypatch.delenv("KT_SINIR_IYILESTIRME", raising=False)
    alinan = _hat_ayarini_yakala(monkeypatch)
    assert alinan["konum"][5] == 4  # min_destek_pencere
    assert (alinan["silero_esik"], alinan["min_sessizlik_ms"], alinan["sinir_iyilestirme"]) == (0.4, 300, True)


def test_api_konusmaci_sayisi_verilince_destek_kapali(monkeypatch):
    monkeypatch.delenv("KT_HAT", raising=False)
    alinan = _hat_ayarini_yakala(monkeypatch, konusmaci_sayisi=3)
    assert alinan["konum"][5] == 0 and alinan["sinir_iyilestirme"] is True


def test_api_kt_hat_e4_eski_davranis(monkeypatch):
    monkeypatch.setenv("KT_HAT", "e4")
    monkeypatch.delenv("KT_SINIR_IYILESTIRME", raising=False)
    alinan = _hat_ayarini_yakala(monkeypatch)
    assert alinan["konum"][5] == 0
    assert (alinan["silero_esik"], alinan["min_sessizlik_ms"], alinan["sinir_iyilestirme"]) == (0.5, 300, False)


def test_api_sinir_iyilestirme_ortam_degiskeni_ustune_yazar(monkeypatch):
    monkeypatch.delenv("KT_HAT", raising=False)
    monkeypatch.setenv("KT_SINIR_IYILESTIRME", "0")
    assert _hat_ayarini_yakala(monkeypatch)["sinir_iyilestirme"] is False
    monkeypatch.setenv("KT_HAT", "e4")
    monkeypatch.setenv("KT_SINIR_IYILESTIRME", "1")
    assert _hat_ayarini_yakala(monkeypatch)["sinir_iyilestirme"] is True


def test_api_mfcc_eski_davranista_kalir(monkeypatch):
    monkeypatch.delenv("KT_HAT", raising=False)
    monkeypatch.delenv("KT_SINIR_IYILESTIRME", raising=False)
    alinan = _hat_ayarini_yakala(monkeypatch, yontem="mfcc")
    assert alinan["konum"][5] == 0 and alinan["silero_esik"] == 0.5 and alinan["sinir_iyilestirme"] is False


def kur(tmp_path, **ayar):
    hat = ayar.pop("hat", None) or SahteHat()
    ayar.setdefault("isinma", None)
    ayar.setdefault("sifre", None)
    ayar.setdefault("ornek_dizini", None)
    ayar.setdefault("cors_kaynaklari", [])
    ayar.setdefault("kok_dizin", str(tmp_path / "api"))
    return create_app(hat=hat, **ayar), hat


def yukle(istemci, ad="kayit.wav", icerik=None, **alanlar):
    dosyalar = {"dosya": (ad, icerik if icerik is not None else wav_baytlari(), "audio/wav")}
    for k in [k for k, v in alanlar.items() if isinstance(v, tuple)]:
        dosyalar[k] = alanlar.pop(k)
    return istemci.post("/api/analizler", files=dosyalar, data={k: str(v) for k, v in alanlar.items()})


def analiz_et(istemci, **alanlar) -> str:
    r = yukle(istemci, **alanlar)
    assert r.status_code == 202, r.text
    kimlik = r.json()["id"]
    assert olaylari_oku(istemci, kimlik)[-1][0] == "tamam"
    return kimlik


@pytest.fixture
def istemci(tmp_path):
    app, hat = kur(tmp_path)
    with TestClient(app) as c:
        c.hat = hat
        yield c


# --- sağlık, başlatma, SSE ---

def test_saglik_alanlari(istemci):
    r = istemci.get("/api/saglik")
    assert r.status_code == 200
    assert r.json() == {"hazir": True, "cihaz": "cpu", "gpu_adi": None, "sira": 0}


def test_analiz_baslat_ve_sse_sirasi(istemci):
    r = yukle(istemci, "toplanti.wav")
    assert r.status_code == 202
    govde = r.json()
    assert set(govde) == {"id", "sira"} and govde["sira"] == 0
    olaylar = olaylari_oku(istemci, govde["id"])
    adlar = [a for a, _ in olaylar]
    assert adlar[0] == "sira" and adlar[-1] == "tamam" and olaylar[-1][1] == {"id": govde["id"]}
    assert set(adlar) <= {"sira", "asama", "tamam"}
    asamalar = [v for a, v in olaylar if a == "asama"]
    sirali = [SIRA.index(v["ad"]) for v in asamalar]
    assert sirali == sorted(sirali)
    assert "hazirlik" not in {v["ad"] for v in asamalar}  # modeller hazırken hazirlik gönderilmez
    assert [s for s in dict.fromkeys(v["ad"] for v in asamalar)] == ["okuma", "vad", "oznitelik", "kumeleme"]
    for v in asamalar:
        assert 0.0 <= v["oran"] <= 1.0 and v["metin"]
    vad_son = [v for v in asamalar if v["ad"] == "vad"][-1]
    assert vad_son["vad_bolgeleri"] == [[0.0, 3.0], [3.5, 7.0]]
    kume = [v["oran"] for v in asamalar if v["ad"] == "kumeleme"]
    assert kume == sorted(kume) and kume[-1] == 1.0
    assert any(v["metin"] == "Sonuç hazırlanıyor" and v["oran"] == pytest.approx(0.9) for v in asamalar
               if v["ad"] == "kumeleme")
    assert max(o for o in kume if o < 1.0) <= 1.0


def test_gec_baglanan_istemci_gunlugu_bastan_alir(istemci):
    kimlik = analiz_et(istemci)
    olaylar = olaylari_oku(istemci, kimlik)
    assert olaylar[0][0] == "sira" and olaylar[-1][0] == "tamam"


def test_modeller_hazir_degilken_hazirlik_en_basta_gonderilir(tmp_path):
    kapi = threading.Event()
    app, _ = kur(tmp_path, isinma=lambda: kapi.wait(10))
    with TestClient(app) as c:
        assert c.get("/api/saglik").json()["hazir"] is False
        kimlik = yukle(c).json()["id"]
        threading.Timer(0.4, kapi.set).start()
        olaylar = olaylari_oku(c, kimlik)
        asamalar = [v for a, v in olaylar if a == "asama"]
        assert asamalar[0] == {"ad": "hazirlik", "oran": 0.0, "metin": "Modeller hazırlanıyor"}
        assert [v["ad"] for v in asamalar].count("hazirlik") == 1
        assert asamalar[1]["ad"] == "okuma"
        assert olaylar[-1][0] == "tamam"
        assert c.get("/api/saglik").json()["hazir"] is True


def test_isinma_basarisizsa_is_hata_ile_biter(tmp_path):
    def bozuk():
        raise RuntimeError("model yok")

    app, _ = kur(tmp_path, isinma=bozuk)
    with TestClient(app) as c:
        kimlik = yukle(c).json()["id"]
        olaylar = olaylari_oku(c, kimlik)
        assert olaylar[-1][0] == "hata" and "Modeller yüklenemedi" in olaylar[-1][1]["mesaj"]
        assert c.get("/api/saglik").json()["hazir"] is False
        r = c.get(f"/api/analizler/{kimlik}")
        assert r.status_code == 422 and r.json()["hata"]["kod"] == "ANALIZ_HATASI"


def test_tek_calisan_isler_sirayla(tmp_path):
    kapi = threading.Event()
    hat = SahteHat(kapi=kapi)
    app, _ = kur(tmp_path, hat=hat)
    with TestClient(app) as c:
        a = yukle(c, "a.wav").json()
        b = yukle(c, "b.wav", icerik=wav_baytlari(1.5)).json()
        assert a["sira"] == 0 and b["sira"] == 1
        assert c.get("/api/saglik").json()["sira"] == 2
        kapi.set()
        olay_b = olaylari_oku(c, b["id"])
        olay_a = olaylari_oku(c, a["id"])
        assert olay_a[-1][0] == olay_b[-1][0] == "tamam"
        assert olay_b[0] == ("sira", {"konum": 1})
        assert hat.cagri == 2 and hat.en_cok_aktif == 1
        assert c.get("/api/saglik").json()["sira"] == 0


# --- sonuç ---

def test_sonuc_sozlesmeye_uyar(istemci):
    kimlik = analiz_et(istemci, ad="toplanti.wav")
    r = istemci.get(f"/api/analizler/{kimlik}")
    assert r.status_code == 200
    s = Sonuc.model_validate(r.json())
    assert s.id == kimlik and s.dosya_adi == "toplanti.wav" and s.sure_sn == SES_SN
    assert [k.kod for k in s.konusmacilar] == ["spk00", "spk01"]
    assert [k.ad for k in s.konusmacilar] == ["Konuşmacı 1", "Konuşmacı 2"]
    assert sum(k.pay for k in s.konusmacilar) == pytest.approx(1.0, abs=1e-3)
    assert all(k.renk.startswith("#") and len(k.renk) == 7 for k in s.konusmacilar)
    assert len(s.segmentler) == 2 and s.segmentler[0].kod != s.segmentler[1].kod
    assert len(s.degisimler) == 1 == s.ozet.degisim_sayisi and s.ozet.konusmaci_sayisi == 2
    assert s.degisimler[0].zaman == pytest.approx(s.segmentler[1].bas)
    assert 1500 < len(s.dalga.noktalar) <= 2000 and s.dalga.adim_sn == pytest.approx(SES_SN / len(s.dalga.noktalar), rel=1e-3)
    assert all(lo <= hi for lo, hi in s.dalga.noktalar)
    t = s.teknik
    assert t.yontem == "ecapa" and t.cihaz == "cpu" and t.metrikler is None and t.referans is None
    assert t.vad_bolgeleri == [(0.0, 3.0), (3.5, 7.0)]
    assert 0 < len(t.gomme_haritasi) <= 1500 and {p.kod for p in t.gomme_haritasi} == {"spk00", "spk01"}
    assert all(-1.0 <= p.x <= 1.0 and -1.0 <= p.y <= 1.0 for p in t.gomme_haritasi)
    assert t.benzerlik.kodlar == ["spk00", "spk01"] and t.benzerlik.matris[0][0] == pytest.approx(1.0)
    assert t.asama_sureleri.okuma == pytest.approx(0.01)
    assert t.rttm.splitlines()[0].startswith("SPEAKER toplanti 1 0.000")
    assert "Kayıtta 2 kişi konuşuyor" in s.ozet.cumle


def test_referansla_metrikler_dolar(istemci):
    kimlik = analiz_et(istemci, referans=("ref.rttm", RTTM_REFERANS.encode(), "text/plain"))
    s = Sonuc.model_validate(istemci.get(f"/api/analizler/{kimlik}").json())
    assert s.teknik.referans is not None and len(s.teknik.referans) == 2
    m = s.teknik.metrikler
    assert m is not None and 0.0 <= m.der < 0.5 and 0.0 <= m.f1 <= 1.0


def test_bozuk_referans_400(istemci):
    r = yukle(istemci, referans=("ref.rttm", b"SPEAKER x 1 abc", "text/plain"))
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "REFERANS_BOZUK"


def test_konusmaci_sayisi_ve_esik_denetlenir(istemci):
    assert yukle(istemci, konusmaci_sayisi="abc").status_code == 400
    assert yukle(istemci, konusmaci_sayisi=-1).json()["hata"]["kod"] == "GECERSIZ_PARAMETRE"
    kimlik = analiz_et(istemci, konusmaci_sayisi=1)
    assert Sonuc.model_validate(istemci.get(f"/api/analizler/{kimlik}").json()).ozet.konusmaci_sayisi == 1


def test_sonuc_hazir_degilken_409_ve_bilinmeyen_404(tmp_path):
    kapi = threading.Event()
    app, _ = kur(tmp_path, hat=SahteHat(kapi=kapi))
    with TestClient(app) as c:
        kimlik = yukle(c).json()["id"]
        r = c.get(f"/api/analizler/{kimlik}")
        assert r.status_code == 409 and r.json()["hata"]["kod"] == "HENUZ_HAZIR"
        kapi.set()
        olaylari_oku(c, kimlik)
    app2, _ = kur(tmp_path / "x")
    with TestClient(app2) as c:
        for yol in ("0" * 32, "../etc", "abc", "%2e%2e"):
            r = c.get(f"/api/analizler/{yol}")
            assert r.status_code == 404 and r.json()["hata"]["kod"] == "BULUNAMADI"
        assert c.get("/api/yok").json()["hata"]["kod"] == "BULUNAMADI"


# --- hatalı girdiler ---

def test_dosya_eksik_ve_cakisma(istemci):
    r = istemci.post("/api/analizler", data={"esik": "0.7"})
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "DOSYA_EKSIK"
    r = istemci.post("/api/analizler", files={"dosya": ("a.wav", wav_baytlari(), "audio/wav")},
                     data={"ornek_kimlik": "x"})
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "DOSYA_VE_ORNEK"


def test_desteklenmeyen_ve_bos_dosya(istemci):
    r = yukle(istemci, "not.txt", b"merhaba")
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "DESTEKLENMEYEN_BICIM"
    r = yukle(istemci, "bos.wav", b"")
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "DOSYA_BOS"


def test_hatali_dosya_sse_hata_olayi_ve_422(tmp_path):
    app = create_app(isinma=None, sifre=None, ornek_dizini=None, cors_kaynaklari=[], kok_dizin=str(tmp_path / "g"))
    with TestClient(app) as c:  # gerçek hat: ses_yukle bozuk WAV'ı model yüklemeden reddeder
        kimlik = yukle(c, "bozuk kayit.wav", b"RIFFxxxxWAVEnot-audio").json()["id"]
        olaylar = olaylari_oku(c, kimlik)
        assert olaylar[-1][0] == "hata"
        assert "bozuk_kayit" in olaylar[-1][1]["mesaj"] and "**" not in olaylar[-1][1]["mesaj"]
        r = c.get(f"/api/analizler/{kimlik}")
        assert r.status_code == 422 and r.json()["hata"]["kod"] == "ANALIZ_HATASI"
        assert c.get("/api/saglik").json()["sira"] == 0  # hata kuyruğu tıkamaz
        assert olaylari_oku(c, yukle(c).json()["id"])[-1][0] in ("hata", "tamam")


def test_yukleme_siniri_413(tmp_path):
    app, _ = kur(tmp_path, yukleme_siniri_bayt=1024)
    with TestClient(app) as c:
        buyuk = yukle(c, icerik=b"\0" * 400_000)  # gövde sınır + zarf payını aşar: akışta kesilir
        assert buyuk.status_code == 413 and buyuk.json()["hata"]["kod"] == "DOSYA_COK_BUYUK"
        orta = yukle(c, icerik=b"\0" * 100_000)  # zarf payı içinde: işleyici dosya boyutunu denetler
        assert orta.status_code == 413 and orta.json()["hata"]["kod"] == "DOSYA_COK_BUYUK"
        assert c.get("/api/saglik").json()["sira"] == 0


def test_yukleme_siniri_ortam_degiskeni(monkeypatch):
    from src.api import guvenlik

    assert guvenlik.yukleme_siniri_bayt() == 500 * 1024 * 1024
    monkeypatch.setenv("KT_MAKS_YUKLEME_MB", "2")
    assert guvenlik.yukleme_siniri_bayt() == 2 * 1024 * 1024
    for kotu in ("abc", "0", "-3"):
        monkeypatch.setenv("KT_MAKS_YUKLEME_MB", kotu)
        with pytest.raises(ValueError):
            guvenlik.yukleme_siniri_bayt()


def test_dosya_adi_yola_girmez(istemci, tmp_path):
    kimlik = analiz_et(istemci, ad="../../kotu ad/..\\x.wav")
    s = istemci.get(f"/api/analizler/{kimlik}").json()
    assert s["dosya_adi"] == "x.wav"
    ic = list((tmp_path / "api" / kimlik).iterdir())
    assert [p.name for p in ic] == ["x.wav"]
    assert not (tmp_path / "kotu ad").exists()


# --- ses (Range), yeniden, adlar, dışa aktarma ---

def test_ses_range(istemci):
    icerik = wav_baytlari(1.0)
    kimlik = analiz_et(istemci, icerik=icerik)
    tam = istemci.get(f"/api/analizler/{kimlik}/ses")
    assert tam.status_code == 200 and tam.content == icerik
    assert tam.headers["accept-ranges"] == "bytes" and tam.headers["content-type"] == "audio/wav"
    r = istemci.get(f"/api/analizler/{kimlik}/ses", headers={"Range": "bytes=0-99"})
    assert r.status_code == 206 and r.content == icerik[:100]
    assert r.headers["content-range"] == f"bytes 0-99/{len(icerik)}"
    r = istemci.get(f"/api/analizler/{kimlik}/ses", headers={"Range": "bytes=100-"})
    assert r.status_code == 206 and r.content == icerik[100:]
    r = istemci.get(f"/api/analizler/{kimlik}/ses", headers={"Range": "bytes=-50"})
    assert r.status_code == 206 and r.content == icerik[-50:]
    r = istemci.get(f"/api/analizler/{kimlik}/ses", headers={"Range": f"bytes={len(icerik) + 10}-"})
    assert r.status_code == 416


def test_yeniden_onbellekten_gelir_ve_hizlidir(istemci):
    kimlik = analiz_et(istemci)
    assert istemci.hat.cagri == 1
    t0 = time.perf_counter()
    r = istemci.post(f"/api/analizler/{kimlik}/yeniden", json={"konusmaci_sayisi": 1, "esik": None})
    gecen = time.perf_counter() - t0
    assert r.status_code == 200 and gecen < 1.0
    s = Sonuc.model_validate(r.json())
    assert s.ozet.konusmaci_sayisi == 1 and s.degisimler == [] and len(s.konusmacilar) == 1
    assert s.teknik.benzerlik.kodlar == ["spk00"] and s.teknik.benzerlik.matris == [[1.0]]
    assert istemci.hat.cagri == 1  # hat yeniden çalışmadı: ara sonuçlar önbellekten
    assert Sonuc.model_validate(istemci.get(f"/api/analizler/{kimlik}").json()).ozet.konusmaci_sayisi == 1
    r = istemci.post(f"/api/analizler/{kimlik}/yeniden", json={"konusmaci_sayisi": 2})
    assert r.status_code == 200 and Sonuc.model_validate(r.json()).ozet.konusmaci_sayisi == 2
    r = istemci.post(f"/api/analizler/{kimlik}/yeniden", json={})  # otomatik: varsayılan eşik
    assert Sonuc.model_validate(r.json()).ozet.konusmaci_sayisi == 2 and istemci.hat.cagri == 1


def test_yeniden_gecersiz_ve_onbellek_yoksa(tmp_path):
    app, _ = kur(tmp_path)
    with TestClient(app) as c:
        kimlik = analiz_et(c)
        assert c.post(f"/api/analizler/{kimlik}/yeniden", json={"konusmaci_sayisi": -2}).status_code == 400
        assert c.post(f"/api/analizler/{kimlik}/yeniden", json={"esik": -1}).json()["hata"]["kod"] == "GECERSIZ_PARAMETRE"
        assert c.post(f"/api/analizler/{kimlik}/yeniden", json={"bilinmeyen": 1}).status_code == 422
        app.state.kt.isleyici.onbellek.temizle()
        r = c.post(f"/api/analizler/{kimlik}/yeniden", json={"konusmaci_sayisi": 1})
        assert r.status_code == 409 and r.json()["hata"]["kod"] == "ONBELLEK_YOK"


def test_onbellek_en_cok_4_kayit(tmp_path):
    app, _ = kur(tmp_path)
    with TestClient(app) as c:
        kimlikler = [analiz_et(c, icerik=wav_baytlari(0.5 + 0.1 * i)) for i in range(5)]
        assert len(app.state.kt.isleyici.onbellek) == 4
        assert c.post(f"/api/analizler/{kimlikler[0]}/yeniden", json={}).json()["hata"]["kod"] == "ONBELLEK_YOK"
        assert c.post(f"/api/analizler/{kimlikler[4]}/yeniden", json={}).status_code == 200


def test_adlar_guncellenir_ve_disari_aktarmaya_yansir(istemci):
    kimlik = analiz_et(istemci, ad="gorusme.wav")
    r = istemci.patch(f"/api/analizler/{kimlik}/adlar", json={"spk00": "  Ayşe   Hanım ", "yok": "x"})
    assert r.status_code == 200
    s = Sonuc.model_validate(r.json())
    assert s.konusmacilar[0].ad == "Ayşe Hanım" and s.konusmacilar[1].ad == "Konuşmacı 2"
    assert "Ayşe Hanım" in s.ozet.cumle
    assert Sonuc.model_validate(istemci.get(f"/api/analizler/{kimlik}").json()).konusmacilar[0].ad == "Ayşe Hanım"
    rttm = istemci.get(f"/api/analizler/{kimlik}/disari?bicim=rttm")
    assert rttm.status_code == 200 and "Ayşe_Hanım" in rttm.text and "spk01" in rttm.text
    assert rttm.headers["content-disposition"] == 'attachment; filename="gorusme.rttm"'
    assert istemci.get(f"/api/analizler/{kimlik}").json()["teknik"]["rttm"].count("spk00") == 1  # ham RTTM kodla
    # boş ad özel adı kaldırır
    s = Sonuc.model_validate(istemci.patch(f"/api/analizler/{kimlik}/adlar", json={"spk00": ""}).json())
    assert s.konusmacilar[0].ad == "Konuşmacı 1"
    assert istemci.patch(f"/api/analizler/{kimlik}/adlar", json={"spk00": 5}).status_code == 422


def test_disari_aktarma_bicimleri(istemci):
    kimlik = analiz_et(istemci, ad="kayit.wav")
    rttm = istemci.get(f"/api/analizler/{kimlik}/disari")  # varsayılan rttm
    assert rttm.status_code == 200 and len(rttm.text.splitlines()) == 2
    assert rttm.text.splitlines()[0].split()[:2] == ["SPEAKER", "kayit"]
    r = istemci.get(f"/api/analizler/{kimlik}/disari", params={"bicim": "csv"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    satirlar = list(csv.reader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert satirlar[0] == ["baslangic", "bitis", "sure", "konusmaci_kod", "konusmaci_ad"]
    assert len(satirlar) == 3 and satirlar[1][3] in ("spk00", "spk01") and satirlar[1][4].startswith("Konuşmacı")
    r = istemci.get(f"/api/analizler/{kimlik}/disari", params={"bicim": "json"})
    assert r.status_code == 200 and Sonuc.model_validate(r.json()).id == kimlik
    r = istemci.get(f"/api/analizler/{kimlik}/disari", params={"bicim": "pdf"})
    assert r.status_code == 400 and r.json()["hata"]["kod"] == "GECERSIZ_BICIM"


# --- demo kilidi, CORS ---

def test_demo_kilidi_kapaliysa_giris_gerekmez(istemci):
    assert istemci.post("/api/giris", json={"sifre": "herhangi"}).json() == {"tamam": True}
    assert "set-cookie" not in istemci.post("/api/giris", json={"sifre": "x"}).headers
    assert istemci.get("/api/ornekler").status_code == 200


def test_demo_kilidi(tmp_path):
    app, _ = kur(tmp_path, sifre="gizli-sifre")
    with TestClient(app) as c:
        assert c.get("/api/saglik").status_code == 200  # sağlık ve giriş açık
        for istek in (lambda: c.get("/api/ornekler"), lambda: yukle(c), lambda: c.get(f"/api/analizler/{'0' * 32}"),
                      lambda: c.get(f"/api/analizler/{'0' * 32}/olaylar")):
            r = istek()
            assert r.status_code == 401 and r.json()["hata"]["kod"] == "YETKISIZ"
        r = c.post("/api/giris", json={"sifre": "yanlis"})
        assert r.status_code == 401 and r.json()["hata"]["kod"] == "HATALI_SIFRE"
        assert c.get("/api/ornekler").status_code == 401
        r = c.post("/api/giris", json={"sifre": "gizli-sifre"})
        assert r.status_code == 200 and r.json() == {"tamam": True}
        cerez = r.headers["set-cookie"]
        assert cerez.startswith("kt_oturum=") and "HttpOnly" in cerez and "SameSite=lax" in cerez
        assert "gizli-sifre" not in cerez
        assert c.get("/api/ornekler").status_code == 200
        assert analiz_et(c)
    with TestClient(app) as sahte:  # uydurma jeton
        sahte.cookies.set("kt_oturum", "uydurma")
        assert sahte.get("/api/ornekler").status_code == 401


def test_https_arkasinda_cerez_secure(tmp_path):
    app, _ = kur(tmp_path, sifre="s")
    with TestClient(app) as c:
        r = c.post("/api/giris", json={"sifre": "s"}, headers={"X-Forwarded-Proto": "https"})
        assert "Secure" in r.headers["set-cookie"]


def test_hatali_giris_sayisi_sinirlanir(tmp_path):
    app, _ = kur(tmp_path, sifre="dogru")
    with TestClient(app) as c:
        for _ in range(5):
            assert c.post("/api/giris", json={"sifre": "yanlis"}).status_code == 401
        r = c.post("/api/giris", json={"sifre": "dogru"})
        assert r.status_code == 429 and r.json()["hata"]["kod"] == "DENEME_COK"


def test_demo_kilidi_birim():
    from src.api.guvenlik import DemoKilidi, GirisKilitli

    saat = [0.0]
    k = DemoKilidi("s", saat=lambda: saat[0], oturum_sn=100, maks_deneme=2, kilit_sn=10)
    jeton = k.giris("s", "a")
    assert jeton and k.gecerli(jeton) and not k.gecerli("baska") and not k.gecerli(None)
    saat[0] = 101.0
    assert not k.gecerli(jeton)  # süresi doldu
    assert k.giris("x", "b") is None and k.giris("x", "b") is None
    with pytest.raises(GirisKilitli):
        k.giris("s", "b")
    assert k.giris("s", "c")  # kilit istemciye özel
    saat[0] = 120.0
    assert k.giris("s", "b")  # kilit süresi doldu
    assert DemoKilidi(None).gecerli(None)  # kilit kapalı


def test_cors_yalniz_verilen_adreslere(tmp_path):
    app, _ = kur(tmp_path, cors_kaynaklari=["http://localhost:5173"])
    with TestClient(app) as c:
        iyi = c.options("/api/analizler", headers={"Origin": "http://localhost:5173",
                                                   "Access-Control-Request-Method": "POST"})
        assert iyi.headers["access-control-allow-origin"] == "http://localhost:5173"
        assert iyi.headers["access-control-allow-credentials"] == "true"
        kotu = c.options("/api/analizler", headers={"Origin": "http://kotu.example",
                                                    "Access-Control-Request-Method": "POST"})
        assert "access-control-allow-origin" not in kotu.headers
        assert c.get("/api/saglik", headers={"Origin": "http://kotu.example"}).headers.get(
            "access-control-allow-origin") is None


def test_cors_varsayilan_kapali(istemci):
    r = istemci.get("/api/saglik", headers={"Origin": "http://localhost:5173"})
    assert "access-control-allow-origin" not in r.headers


def test_cors_ortam_degiskeni(monkeypatch):
    from src.api import guvenlik

    assert guvenlik.cors_kaynaklari() == []
    monkeypatch.setenv("KT_CORS_KAYNAKLAR", "http://a.example/, http://b.example ,")
    assert guvenlik.cors_kaynaklari() == ["http://a.example", "http://b.example"]
    monkeypatch.setenv("KT_CORS_KAYNAKLAR", "*")
    with pytest.raises(ValueError):
        guvenlik.cors_kaynaklari()


def test_eski_kayitlar_atilir_ve_klasoru_silinir(tmp_path):
    app, _ = kur(tmp_path, maks_kayit=2)
    with TestClient(app) as c:
        k1 = analiz_et(c, icerik=wav_baytlari(0.5))
        k2 = analiz_et(c, icerik=wav_baytlari(0.6))
        k3 = analiz_et(c, icerik=wav_baytlari(0.7))
        assert c.get(f"/api/analizler/{k1}").status_code == 404
        assert not (tmp_path / "api" / k1).exists() and (tmp_path / "api" / k3).exists()
        assert c.get(f"/api/analizler/{k2}").status_code == 200
