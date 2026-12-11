"""FastAPI uygulaması: rotalar, hata biçimi, güvenlik ara katmanları. Sözleşme: docs/api.md.

``create_app`` her şeyi enjekte edilebilir alır (sahte hat, sahte ısınma, örnek klasörü, şifre ...);
verilmeyenler ortam değişkenlerinden okunur (KT_DEMO_SIFRE, KT_MAKS_YUKLEME_MB, KT_CORS_KAYNAKLAR,
KT_ORNEK_DIZIN, KT_MAKS_ANALIZ).
"""
import asyncio
import json
import os
import re
import shutil
import tempfile
import uuid
from contextlib import asynccontextmanager
from types import SimpleNamespace

import anyio
from fastapi import APIRouter, Body, Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.cors import CORSMiddleware

from .. import arayuz, cikti, main as ana, onbellek as onb, ses_girdi
from . import baglanti, guvenlik, ornekler, sonuc as sn
from .isleyici import ApiHatasi, Isinma, Isleyici, cihaz_bilgisi, modelleri_isit, varsayilan_hat, varsayilan_kumele
from .kuyruk import Kayit, Kuyruk
from .modeller import (AnalizBaslatYaniti, GirisIstegi, GirisYaniti, Ornek, SaglikYaniti, Sonuc,
                       YenidenAnalizIstegi)

KIMLIK_DESENI = re.compile(r"[0-9a-f]{32}")
REFERANS_EN_COK_BAYT = 5 * 1024 * 1024
SSE_KALP_SN = 15
VARSAYILAN = object()  # "ortam değişkeninden / varsayılan gerçek bileşenden al"
MEDYA_TURLERI = {".wav": "audio/wav", ".mp3": "audio/mpeg", ".flac": "audio/flac"}


def hata_yaniti(durum: int, kod: str, mesaj: str) -> JSONResponse:
    return JSONResponse({"hata": {"kod": kod, "mesaj": mesaj}}, status_code=durum)


def _sse(ad: str, veri: dict) -> str:
    return f"event: {ad}\ndata: {json.dumps(veri, ensure_ascii=False)}\n\n"


def _dosya_adi_temizle(ad: str) -> str:
    """Yükleme adından yalnızca son bileşen, denetim karakterleri atılmış ve kısaltılmış (yola girmez)."""
    ad = os.path.basename((ad or "").replace("\\", "/"))
    ad = "".join(c for c in ad if c.isprintable())[:200].strip()
    return ad or "ses"


def _yukle_yaz(kaynak, hedef: str, sinir: int) -> int:
    toplam = 0
    with open(hedef, "wb") as f:
        while True:
            parca = kaynak.read(1 << 20)
            if not parca:
                break
            toplam += len(parca)
            if toplam > sinir:
                raise ApiHatasi(413, "DOSYA_COK_BUYUK",
                                f"Yükleme sınırı aşıldı (en fazla {sinir / (1024 * 1024):g} MB).")
            f.write(parca)
    return toplam


def _referans_oku(yol: str):
    try:
        return cikti.rttm_oku(yol)
    except (OSError, ValueError) as e:
        raise ApiHatasi(400, "REFERANS_BOZUK", f"Referans RTTM okunamadı: {e}") from e


def create_app(*, hat=None, kumele=None, isinma=VARSAYILAN, cihaz=None, ornek_dizini=VARSAYILAN,
               sifre=VARSAYILAN, yukleme_siniri_bayt: int | None = None, cors_kaynaklari=VARSAYILAN,
               maks_kayit: int | None = None, onbellek: onb.HatOnbellegi | None = None,
               kok_dizin: str | None = None) -> FastAPI:
    """API uygulamasını kurar.

    hat: (yol, yontem, konusmaci_sayisi, esik, ilerleme) -> main._hat_ayrintili sözlüğü (varsayılan gerçek hat).
    kumele: (bolgeler, pencereler, X, konusmaci_sayisi, esik, *, ses, sr, yontem) -> segmentler (varsayılan:
    isleyici.varsayilan_kumele; hat ile aynı küme destek sınırı ve sınır iyileştirme ayarı).
    isinma: modelleri ısıtan çağrılabilir; ``None`` = ısınma yok (hazir hep True); verilmezse gerçek modeller.
    cihaz: () -> ("gpu"|"cpu", gpu adı | None).
    """
    sifre = guvenlik.demo_sifresi() if sifre is VARSAYILAN else sifre
    siniri = yukleme_siniri_bayt if yukleme_siniri_bayt is not None else guvenlik.yukleme_siniri_bayt()
    cors = guvenlik.cors_kaynaklari() if cors_kaynaklari is VARSAYILAN else list(cors_kaynaklari)
    maks = maks_kayit if maks_kayit is not None else int(os.environ.get("KT_MAKS_ANALIZ", "20"))
    if ornek_dizini is VARSAYILAN:
        ornek_dizini = ornekler.ornek_dizini()
    if isinma is VARSAYILAN:
        isinma_nesnesi = Isinma(modelleri_isit, cihaz or cihaz_bilgisi)
    elif isinma is None:
        isinma_nesnesi = None
    else:
        isinma_nesnesi = Isinma(isinma, cihaz or (lambda: ("cpu", None)))

    kok = kok_dizin or tempfile.mkdtemp(prefix="kt_api_")
    os.makedirs(kok, exist_ok=True)
    isleyici = Isleyici(hat or varsayilan_hat, kumele or varsayilan_kumele, onbellek, isinma_nesnesi)
    kuyruk = Kuyruk(isleyici.isle, maks, sil=lambda k: shutil.rmtree(k.klasor, ignore_errors=True))
    durum = SimpleNamespace(kok=kok, sinir=siniri, kilit=guvenlik.DemoKilidi(sifre), kuyruk=kuyruk,
                            isleyici=isleyici, isinma=isinma_nesnesi, ornekler=ornekler.OrnekDeposu(ornek_dizini))

    @asynccontextmanager
    async def omur(_app):
        _baslat(durum)
        try:
            yield
        finally:
            kuyruk.durdur()
            shutil.rmtree(kok, ignore_errors=True)

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=omur)
    app.state.kt = durum
    _hatalari_bagla(app)
    app.include_router(_acik_rotalar())
    app.include_router(_korumali_rotalar())
    app.add_middleware(guvenlik.YuklemeSiniri, yol="/api/analizler", en_cok_bayt=siniri)
    if cors:
        app.add_middleware(CORSMiddleware, allow_origins=cors, allow_credentials=True,
                           allow_methods=["GET", "POST", "PATCH"], allow_headers=["Content-Type"])
    return app


def _baslat(durum) -> None:
    """Çalışanı ve ısınmayı başlatır (tekrar çağrılabilir)."""
    durum.kuyruk.baslat()
    if durum.isinma is not None:
        durum.isinma.baslat()


def _hatalari_bagla(app: FastAPI) -> None:
    @app.exception_handler(ApiHatasi)
    async def _api(_r, e: ApiHatasi):
        return hata_yaniti(e.durum, e.kod, e.mesaj)

    @app.exception_handler(RequestValidationError)
    async def _dogrulama(_r, e: RequestValidationError):
        ayrinti = "; ".join(f"{'.'.join(str(x) for x in h['loc'][1:])}: {h['msg']}".strip(": ") for h in e.errors())
        return hata_yaniti(422, "GECERSIZ_ISTEK", f"İstek geçersiz: {ayrinti}")

    @app.exception_handler(StarletteHTTPException)
    async def _http(_r, e: StarletteHTTPException):
        kodlar = {404: "BULUNAMADI", 405: "YONTEM_YOK"}
        mesajlar = {404: "İstenen kaynak bulunamadı.", 405: "Bu yöntem bu adreste desteklenmiyor."}
        return hata_yaniti(e.status_code, kodlar.get(e.status_code, f"HTTP_{e.status_code}"),
                           mesajlar.get(e.status_code, str(e.detail)))

    @app.exception_handler(Exception)
    async def _genel(_r, _e: Exception):
        return hata_yaniti(500, "SUNUCU_HATASI", "Beklenmeyen bir sunucu hatası oluştu.")


def _durum(request: Request):
    return request.app.state.kt


def yetki(request: Request) -> None:
    if not _durum(request).kilit.gecerli(request.cookies.get(guvenlik.COOKIE_ADI)):
        raise ApiHatasi(401, "YETKISIZ", "Bu işlem için giriş yapmalısınız.")


def _kayit_bul(request: Request, kimlik: str) -> Kayit:
    kayit = _durum(request).kuyruk.al(kimlik) if KIMLIK_DESENI.fullmatch(kimlik) else None
    if kayit is None:
        raise ApiHatasi(404, "BULUNAMADI", "İstenen analiz kaydı bulunamadı.")
    return kayit


def _hazir_sonuc(kayit: Kayit) -> Sonuc:
    if kayit.durum == "hata":
        raise ApiHatasi(422, "ANALIZ_HATASI", kayit.hata or "Analiz başarısız oldu.")
    if kayit.durum != "tamam":
        raise ApiHatasi(409, "HENUZ_HAZIR", "Analiz henüz tamamlanmadı.")
    return kayit.sonuc


def _acik_rotalar() -> APIRouter:
    r = APIRouter(prefix="/api")

    @r.post("/giris")
    def giris(govde: GirisIstegi, request: Request, response: Response) -> GirisYaniti:
        kilit = _durum(request).kilit
        if not kilit.acik:
            return GirisYaniti(tamam=True)
        istemci = request.client.host if request.client else ""
        try:
            jeton = kilit.giris(govde.sifre, istemci)
        except guvenlik.GirisKilitli as e:
            raise ApiHatasi(429, "DENEME_COK", str(e).capitalize() + ".") from e
        if jeton is None:
            raise ApiHatasi(401, "HATALI_SIFRE", "Girilen şifre doğrulanamadı. Lütfen kontrol edip yeniden deneyin.")
        https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
        response.set_cookie(guvenlik.COOKIE_ADI, jeton, max_age=guvenlik.OTURUM_SN, httponly=True,
                            samesite="lax", secure=https, path="/")
        return GirisYaniti(tamam=True)

    @r.get("/saglik")
    def saglik(request: Request) -> SaglikYaniti:
        d = _durum(request)
        i = d.isinma
        return SaglikYaniti(hazir=i.hazir if i else True, cihaz=i.cihaz if i else "cpu",
                            gpu_adi=i.gpu_adi if i else None, sira=d.kuyruk.sira_sayisi())

    return r


def _korumali_rotalar() -> APIRouter:
    r = APIRouter(prefix="/api", dependencies=[Depends(yetki)])

    @r.get("/ornekler")
    def ornek_listesi(request: Request) -> list[Ornek]:
        return _durum(request).ornekler.liste()

    @r.post("/analizler", status_code=202)
    async def analiz_baslat(request: Request) -> AnalizBaslatYaniti:
        d = _durum(request)
        async with request.form() as form:
            dosya = form.get("dosya")
            dosya = dosya if isinstance(dosya, UploadFile) and (dosya.filename or "") != "" else None
            ornek = form.get("ornek_kimlik")
            ornek = ornek if isinstance(ornek, str) and ornek.strip() != "" else None
            link = form.get("baglanti")
            if isinstance(link, str):
                link = link.strip() or None
            elif link is not None:
                raise ApiHatasi(400, "BAGLANTI_GECERSIZ", "Ses bağlantısı metin biçiminde olmalı.")
            girdiler = sum(deger is not None for deger in (dosya, ornek, link))
            if girdiler == 0:
                raise ApiHatasi(400, "DOSYA_EKSIK", "Ses dosyası, örnek veya HTTPS bağlantısı gönderin.")
            if girdiler > 1:
                raise ApiHatasi(400, "DOSYA_VE_ORNEK",
                                "dosya, ornek_kimlik ve baglanti alanlarından yalnızca biri gönderilebilir.")
            sayilar = (form.get("konusmaci_sayisi"), form.get("esik"))
            try:
                if any(isinstance(s, UploadFile) for s in sayilar):
                    raise ValueError("konusmaci_sayisi ve esik dosya olamaz")
                k, e = arayuz.girdileri_denetle(*sayilar)
            except ValueError as err:
                raise ApiHatasi(400, "GECERSIZ_PARAMETRE", f"Geçersiz parametre: {err}") from err
            referans_dosyasi = form.get("referans")
            referans_dosyasi = (referans_dosyasi if isinstance(referans_dosyasi, UploadFile)
                                and (referans_dosyasi.filename or "") != "" else None)

            kimlik = uuid.uuid4().hex
            klasor = os.path.join(d.kok, kimlik)
            os.makedirs(klasor)
            try:
                baglanti_yolu = baglanti_adi = None
                if link is not None:
                    baglanti_yolu, baglanti_adi = await baglanti.indir(link, klasor, d.sinir)
                kayit = await _kayit_hazirla(
                    d, kimlik, klasor, dosya, ornek, referans_dosyasi, k, e,
                    baglanti_yolu=baglanti_yolu, baglanti_adi=baglanti_adi,
                )
            except BaseException:
                shutil.rmtree(klasor, ignore_errors=True)
                raise
        _baslat(d)
        konum = d.kuyruk.ekle(kayit)
        return JSONResponse(AnalizBaslatYaniti(id=kimlik, sira=konum).model_dump(), status_code=202)

    @r.get("/analizler/{kimlik}/olaylar")
    async def olaylar(kimlik: str, request: Request):
        kayit = _kayit_bul(request, kimlik)
        return StreamingResponse(_akis(kayit), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @r.get("/analizler/{kimlik}")
    def sonuc_getir(kimlik: str, request: Request) -> Response:
        sonuc = _hazir_sonuc(_kayit_bul(request, kimlik))
        return Response(sonuc.model_dump_json(), media_type="application/json")

    @r.get("/analizler/{kimlik}/ses")
    def ses(kimlik: str, request: Request):
        kayit = _kayit_bul(request, kimlik)
        if not os.path.isfile(kayit.ses_yolu):
            raise ApiHatasi(404, "BULUNAMADI", "Ses dosyası bulunamadı.")
        uzanti = os.path.splitext(kayit.ses_yolu)[1].lower()
        return FileResponse(kayit.ses_yolu, media_type=MEDYA_TURLERI.get(uzanti, "application/octet-stream"))

    @r.post("/analizler/{kimlik}/yeniden")
    def yeniden(kimlik: str, govde: YenidenAnalizIstegi, request: Request) -> Response:
        kayit = _kayit_bul(request, kimlik)
        try:
            k, e = arayuz.girdileri_denetle(govde.konusmaci_sayisi, govde.esik)
        except ValueError as err:
            raise ApiHatasi(400, "GECERSIZ_PARAMETRE", f"Geçersiz parametre: {err}") from err
        sonuc = _durum(request).isleyici.yeniden(kayit, k, e)
        return Response(sonuc.model_dump_json(), media_type="application/json")

    @r.patch("/analizler/{kimlik}/adlar")
    def adlar(kimlik: str, request: Request, govde: dict[str, str] = Body(...)) -> Response:
        kayit = _kayit_bul(request, kimlik)
        _hazir_sonuc(kayit)
        with kayit.kilit:
            yeni = sn.adlari_ayikla(govde, {x.kod for x in kayit.sonuc.konusmacilar})
            for kod, ad in yeni.items():
                if ad:
                    kayit.ozel_adlar[kod] = ad
                else:
                    kayit.ozel_adlar.pop(kod, None)
            kayit.sonuc = sn.adlari_uygula(kayit.sonuc, kayit.ozel_adlar)
            govde_json = kayit.sonuc.model_dump_json()
        return Response(govde_json, media_type="application/json")

    @r.get("/analizler/{kimlik}/disari")
    def disari(kimlik: str, request: Request, bicim: str = "rttm") -> Response:
        kayit = _kayit_bul(request, kimlik)
        sonuc = _hazir_sonuc(kayit)
        if bicim not in ("rttm", "csv", "json"):
            raise ApiHatasi(400, "GECERSIZ_BICIM", "bicim rttm, csv veya json olmalı.")
        ad = f"{sn.dosya_kimligi(sonuc.dosya_adi)}.{bicim}"
        baslik = {"Content-Disposition": f'attachment; filename="{ad}"'}
        if bicim == "rttm":
            return Response(sn.disari_rttm(sonuc, kayit.ozel_adlar), media_type="text/plain; charset=utf-8",
                            headers=baslik)
        if bicim == "csv":
            return Response(sn.csv_metni(sonuc), media_type="text/csv; charset=utf-8", headers=baslik)
        return Response(sonuc.model_dump_json(), media_type="application/json", headers=baslik)

    return r


async def _kayit_hazirla(d, kimlik, klasor, dosya, ornek, referans_dosyasi, k, e,
                         *, baglanti_yolu=None, baglanti_adi=None) -> Kayit:
    """Sesi (yükleme veya örnek) analiz klasörüne koyar, özetini ve referansı hazırlar; Kayit döndürür."""
    referans_yolu = None
    if dosya is not None or baglanti_yolu is not None:
        dosya_adi = _dosya_adi_temizle(dosya.filename if dosya is not None else baglanti_adi)
        uzanti = os.path.splitext(dosya_adi)[1].lower()
        if uzanti not in ses_girdi.DESTEKLENEN:
            raise ApiHatasi(400, "DESTEKLENMEYEN_BICIM", "Desteklenmeyen dosya biçimi; WAV, MP3 veya FLAC yükleyin.")
        ses_yolu = os.path.join(klasor, sn.guvenli_ad(os.path.splitext(dosya_adi)[0]) + uzanti)
        if dosya is not None:
            boyut = await anyio.to_thread.run_sync(_yukle_yaz, dosya.file, ses_yolu, d.sinir)
        else:
            await anyio.to_thread.run_sync(os.replace, baglanti_yolu, ses_yolu)
            boyut = os.path.getsize(ses_yolu)
        if boyut == 0:
            raise ApiHatasi(400, "DOSYA_BOS", "Yüklenen dosya boş.")
    else:
        kaynak, referans_yolu = d.ornekler.coz(ornek)
        dosya_adi = os.path.basename(kaynak)
        ses_yolu = os.path.join(klasor, sn.guvenli_ad(os.path.splitext(dosya_adi)[0]) + os.path.splitext(kaynak)[1].lower())
        await anyio.to_thread.run_sync(shutil.copyfile, kaynak, ses_yolu)

    if referans_dosyasi is not None:  # yüklenen referans, örneğin otomatik referansından önceliklidir
        referans_yolu = os.path.join(klasor, "referans.rttm")
        await anyio.to_thread.run_sync(_yukle_yaz, referans_dosyasi.file, referans_yolu, REFERANS_EN_COK_BAYT)
    referans = _referans_oku(referans_yolu) if referans_yolu else None
    sha = await anyio.to_thread.run_sync(onb.dosya_sha256, ses_yolu)
    return Kayit(kimlik, dosya_adi, klasor, ses_yolu, sha, ana.VARSAYILAN_YONTEM, k, e, referans)


async def _akis(kayit: Kayit):
    """Kaydın olay günlüğünü baştan sona SSE olarak akıtır; son olayda (tamam/hata) biter."""
    dongu = asyncio.get_running_loop()
    uyandir = asyncio.Event()
    kayit.abone_ol(dongu, uyandir)
    sira = 0
    try:
        while True:
            uyandir.clear()
            yeni = kayit.olaylar(sira)
            for ad, veri in yeni:
                sira += 1
                yield _sse(ad, veri)
                if ad in ("tamam", "hata"):
                    return
            if yeni:
                continue
            try:
                await asyncio.wait_for(uyandir.wait(), SSE_KALP_SN)
            except asyncio.TimeoutError:
                yield ": kalp atışı\n\n"
    finally:
        kayit.abone_birak(dongu, uyandir)
