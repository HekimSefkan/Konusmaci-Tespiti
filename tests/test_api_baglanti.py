"""HTTPS ve Google Drive ses bağlantısı indirme testleri (HTTPX MockTransport)."""
import asyncio
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from api_yardimci import SahteHat, olaylari_oku, wav_baytlari
from src.api import baglanti
from src.api.isleyici import ApiHatasi
from src.api.uygulama import create_app


def _indir(url, tmp_path, sinir, transport, cozumle=lambda _host: ["93.184.216.34"]):
    return asyncio.run(baglanti.indir(url, str(tmp_path), sinir, transport=transport, cozumle=cozumle))


@pytest.mark.parametrize(
    ("url", "beklenen"),
    [
        ("https://drive.google.com/file/d/abc_DEF-123/view", "https://drive.google.com/uc?export=download&id=abc_DEF-123"),
        ("https://drive.google.com/open?id=abc_DEF-123", "https://drive.google.com/uc?export=download&id=abc_DEF-123"),
        ("https://drive.google.com/uc?id=abc_DEF-123", "https://drive.google.com/uc?export=download&id=abc_DEF-123"),
    ],
)
def test_drive_linki_dogrudan_indirmeye_cevrilir(url, beklenen):
    assert baglanti._drive_indirme_urlsi(url) == beklenen


def test_drive_onay_sayfasi_tokeni_ile_dosya_indirilir(tmp_path):
    istekler = []

    def yanitla(istek):
        istekler.append(str(istek.url))
        if len(istekler) == 1:
            return httpx.Response(
                200,
                headers={"content-type": "text/html"},
                text='<form action="/uc"><input name="id" value="public-id">'
                     '<input name="confirm" value="t123"></form>',
            )
        return httpx.Response(200, headers={"content-type": "audio/wav"}, content=wav_baytlari())

    yol, ad = _indir(
        "https://drive.google.com/file/d/public-id/view",
        tmp_path,
        1024 * 1024,
        httpx.MockTransport(yanitla),
    )
    assert "export=download&id=public-id" in istekler[0]
    assert "confirm=t123" in istekler[1]
    assert ad.endswith(".wav")
    assert open(yol, "rb").read() == wav_baytlari()


def test_ozel_ip_ssrf_olarak_reddedilir(tmp_path):
    transport = httpx.MockTransport(lambda _request: pytest.fail("Ağ isteği yapılmamalı"))
    with pytest.raises(ApiHatasi) as hata:
        _indir("https://example.com/ses.wav", tmp_path, 1024, transport, lambda _host: ["127.0.0.1"])
    assert hata.value.kod == "BAGLANTI_GECERSIZ"


def test_yonlendirme_ozel_ipye_izin_vermez(tmp_path):
    def yanitla(_istek):
        return httpx.Response(302, headers={"location": "https://127.0.0.1/secret"})

    with pytest.raises(ApiHatasi) as hata:
        _indir("https://example.com/ses.wav", tmp_path, 1024, httpx.MockTransport(yanitla))
    assert hata.value.kod == "BAGLANTI_GECERSIZ"


def test_akistan_dosya_boyutu_sinirlanir(tmp_path):
    class ParcaAkisi(httpx.AsyncByteStream):
        async def __aiter__(self):
            yield b"1234"
            yield b"5678"

    transport = httpx.MockTransport(
        lambda _request: httpx.Response(200, headers={"content-type": "audio/wav"}, stream=ParcaAkisi())
    )
    with pytest.raises(ApiHatasi) as hata:
        _indir("https://example.com/ses.wav", tmp_path, 5, transport)
    assert hata.value.kod == "BAGLANTI_COK_BUYUK"


def test_http_link_reddedilir(tmp_path):
    transport = httpx.MockTransport(lambda _request: pytest.fail("Ağ isteği yapılmamalı"))
    with pytest.raises(ApiHatasi) as hata:
        _indir("http://example.com/ses.wav", tmp_path, 1024, transport)
    assert hata.value.kod == "BAGLANTI_GECERSIZ"


def test_analiz_girdileri_uc_alandan_tam_olarak_biri_olmali(tmp_path):
    app = create_app(
        hat=SahteHat(), isinma=None, sifre=None, ornek_dizini=None,
        cors_kaynaklari=[], kok_dizin=str(tmp_path / "api"),
    )
    with TestClient(app) as istemci:
        cakisma = istemci.post(
            "/api/analizler",
            data={"ornek_kimlik": "x", "baglanti": "https://example.com/ses.wav"},
        )
        assert cakisma.status_code == 400
        assert cakisma.json()["hata"]["kod"] == "DOSYA_VE_ORNEK"
        gecersiz = istemci.post("/api/analizler", data={"baglanti": "http://example.com/ses.wav"})
        assert gecersiz.status_code == 400
        assert gecersiz.json()["hata"]["kod"] == "BAGLANTI_GECERSIZ"


def test_baglantidan_indirilen_ses_analiz_akisine_verilir(tmp_path, monkeypatch):
    async def sahte_indir(_url, dizin, _sinir):
        yol = Path(dizin) / "indirilen.wav"
        yol.write_bytes(wav_baytlari())
        return str(yol), "baglantidan.wav"

    monkeypatch.setattr(baglanti, "indir", sahte_indir)
    app = create_app(
        hat=SahteHat(), isinma=None, sifre=None, ornek_dizini=None,
        cors_kaynaklari=[], kok_dizin=str(tmp_path / "api"),
    )
    with TestClient(app) as istemci:
        yanit = istemci.post("/api/analizler", data={"baglanti": "https://example.com/kayit.wav"})
        assert yanit.status_code == 202
        kimlik = yanit.json()["id"]
        assert olaylari_oku(istemci, kimlik)[-1][0] == "tamam"
        assert istemci.get(f"/api/analizler/{kimlik}").json()["dosya_adi"] == "baglantidan.wav"
