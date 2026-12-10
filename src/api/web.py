"""``app.py --web``: API + (varsa) derlenmiş SPA kökte + klasik Gradio arayüzü /klasik'te.

Yönlendirme sırası: /api (FastAPI rotaları) → /klasik (Gradio) → diğer her GET yolu SPA'ya
(``web/dist``; dosya varsa dosya, yoksa ``index.html``). ``web/dist`` yoksa kökte kısa bir bilgi sayfası durur.
"""
import html
import os

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse

from .. import arayuz
from .isleyici import ApiHatasi
from .uygulama import create_app

VARSAYILAN_DIST = os.path.join(arayuz.KOK, "web", "dist")


def spa_dizini(dist: str | None = None) -> str | None:
    """Derlenmiş istemci klasörü (içinde index.html varsa), yoksa None."""
    dist = os.path.realpath(dist or VARSAYILAN_DIST)
    return dist if os.path.isfile(os.path.join(dist, "index.html")) else None


def _bilgi_sayfasi(klasik: bool) -> str:
    baglanti = '<p><a href="/klasik/">Klasik arayüz</a></p>' if klasik else ""
    return ("<!doctype html><meta charset='utf-8'><title>Konuşmacı Tespiti</title>"
            "<h1>Konuşmacı Tespiti API</h1>"
            f"<p>Web arayüzü derlenmemiş ({html.escape('web/dist')} yok). "
            "API <code>/api</code> altında çalışıyor.</p>" + baglanti)


def _spa_ekle(app: FastAPI, dist: str | None, klasik: bool) -> None:
    kok = dist

    @app.get("/{yol:path}", include_in_schema=False)
    def spa(yol: str, request: Request):
        if yol == "api" or yol.startswith("api/") or yol == "klasik" or yol.startswith("klasik/"):
            raise ApiHatasi(404, "BULUNAMADI", "İstenen kaynak bulunamadı.")
        if kok is None:
            return HTMLResponse(_bilgi_sayfasi(klasik))
        if yol:
            aday = os.path.realpath(os.path.join(kok, *yol.split("/")))
            try:
                icinde = os.path.normcase(os.path.commonpath([aday, kok])) == os.path.normcase(kok)
            except ValueError:  # Windows'ta farklı sürücü ("C:/..." gibi yollar)
                icinde = False
            if icinde and os.path.isfile(aday):
                return FileResponse(aday)
        return FileResponse(os.path.join(kok, "index.html"))


def birlesik_uygulama(*, dist: str | None = None, klasik: bool = True, **api_ayarlari) -> FastAPI:
    """API uygulamasına klasik Gradio arayüzünü ve SPA'yı ekler. ``api_ayarlari`` doğrudan ``create_app``'e gider."""
    app = create_app(**api_ayarlari)
    if klasik:
        import gradio as gr

        from ..arayuz import CSS, arayuz_olustur, tema

        app = gr.mount_gradio_app(app, arayuz_olustur().queue(), path="/klasik", theme=tema(), css=CSS,
                                  footer_links=["gradio", "settings"], mcp_server=False)
    _spa_ekle(app, spa_dizini(dist), klasik)
    return app
