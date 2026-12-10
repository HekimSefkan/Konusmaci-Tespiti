"""app.py --web: argüman denetimi, uvicorn çağrısı, SPA sunumu ve /klasik; --web olmadan eski yol."""
import sys

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient

import app as uygulama_betigi
from api_yardimci import SahteHat, olaylari_oku, wav_baytlari
from src import oznitelik
from src.api import web


def test_web_bayragi_uvicorn_ile_api_uygulamasini_acar(monkeypatch):
    cagrilar = {}
    monkeypatch.setattr(oznitelik, "cpu_yapilandir", lambda: None)
    import uvicorn

    monkeypatch.setattr(uvicorn, "run", lambda app, **kw: cagrilar.update(app=app, **kw))
    monkeypatch.setattr(web, "birlesik_uygulama", lambda **kw: "uygulama")
    assert uygulama_betigi.main(["--web", "--port", "8123", "--host", "0.0.0.0"]) == 0
    assert cagrilar == {"app": "uygulama", "host": "0.0.0.0", "port": 8123, "access_log": False}


@pytest.mark.parametrize("ek", ["--share", "--google-auth"])
def test_web_diger_kiplerle_birlesmez(ek, capsys):
    with pytest.raises(SystemExit) as e:
        uygulama_betigi.main(["--web", ek])
    assert e.value.code == 2 and "--web" in capsys.readouterr().err


def test_web_olmadan_eski_gradio_yolu_calisir(monkeypatch):
    """--web verilmezse uvicorn/FastAPI hiç devreye girmez; Gradio launch çağrılır."""
    from src import arayuz

    monkeypatch.setattr(oznitelik, "cpu_yapilandir", lambda: None)
    cagri = {}

    class SahteBloklar:
        def queue(self):
            return self

        def launch(self, **kw):
            cagri.update(kw)

    monkeypatch.setattr(arayuz, "arayuz_olustur", lambda *a, **k: SahteBloklar())
    monkeypatch.setattr(web, "birlesik_uygulama", lambda **kw: pytest.fail("--web olmadan çağrılmamalı"))
    assert uygulama_betigi.main(["--port", "7999"]) == 0
    assert cagri["server_port"] == 7999 and cagri["server_name"] == "127.0.0.1" and cagri["share"] is False


def dist_olustur(tmp_path):
    d = tmp_path / "dist"
    (d / "assets").mkdir(parents=True)
    (d / "index.html").write_text("<!doctype html><title>SPA</title>", encoding="utf-8")
    (d / "assets" / "uygulama.js").write_text("console.log(1)", encoding="utf-8")
    (tmp_path / "gizli.txt").write_text("dışarıda", encoding="utf-8")
    return d


def test_spa_kokte_sunulur_ve_api_oncelikli(tmp_path):
    d = dist_olustur(tmp_path)
    app = web.birlesik_uygulama(dist=str(d), klasik=False, hat=SahteHat(), isinma=None, sifre=None,
                                cors_kaynaklari=[], ornek_dizini=None, kok_dizin=str(tmp_path / "api"))
    with TestClient(app) as c:
        assert "<title>SPA</title>" in c.get("/").text
        assert c.get("/assets/uygulama.js").text == "console.log(1)"
        assert "<title>SPA</title>" in c.get("/stüdyo/sonuc/12").text  # istemci tarafı yönlendirme: index.html
        assert c.get("/api/saglik").json()["hazir"] is True
        r = c.get("/api/yok")
        assert r.status_code == 404 and r.json()["hata"]["kod"] == "BULUNAMADI"
        assert c.get("/klasik/").status_code == 404  # klasik kapalıyken SPA'ya düşmez
        kimlik = c.post("/api/analizler", files={"dosya": ("a.wav", wav_baytlari(), "audio/wav")}).json()["id"]
        assert olaylari_oku(c, kimlik)[-1][0] == "tamam"


@pytest.mark.parametrize("yol", ["/../gizli.txt", "/%2e%2e/gizli.txt", "/assets/../../gizli.txt",
                                 "/..%2fgizli.txt", "/C:/Windows/win.ini", "/assets/%2e%2e/%2e%2e/gizli.txt"])
def test_spa_dist_disina_cikamaz(tmp_path, yol):
    d = dist_olustur(tmp_path)
    app = web.birlesik_uygulama(dist=str(d), klasik=False, hat=SahteHat(), isinma=None, sifre=None,
                                cors_kaynaklari=[], ornek_dizini=None, kok_dizin=str(tmp_path / "api"))
    with TestClient(app) as c:
        r = c.get(yol)
        assert "dışarıda" not in r.text and "[fonts]" not in r.text.lower()


def test_dist_yoksa_bilgi_sayfasi(tmp_path):
    app = web.birlesik_uygulama(dist=str(tmp_path / "yok"), klasik=False, hat=SahteHat(), isinma=None,
                                sifre=None, cors_kaynaklari=[], ornek_dizini=None, kok_dizin=str(tmp_path / "a"))
    with TestClient(app) as c:
        r = c.get("/")
        assert r.status_code == 200 and "derlenmemiş" in r.text and "/api" in r.text
        assert c.get("/api/saglik").status_code == 200


def test_klasik_gradio_klasik_yolunda(tmp_path):
    pytest.importorskip("gradio")
    d = dist_olustur(tmp_path)
    app = web.birlesik_uygulama(dist=str(d), klasik=True, hat=SahteHat(), isinma=None, sifre=None,
                                cors_kaynaklari=[], ornek_dizini=None, kok_dizin=str(tmp_path / "api"))
    with TestClient(app) as c:
        r = c.get("/klasik/")
        assert r.status_code == 200 and "gradio" in r.text.lower()
        assert "<title>SPA</title>" in c.get("/").text
        assert c.get("/api/saglik").json()["sira"] == 0
