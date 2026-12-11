"""HTTPS ses bağlantılarını güvenli biçimde indirir."""
import asyncio
import ipaddress
import os
import re
import socket
import tempfile
from email.message import Message
from html.parser import HTMLParser
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit, urlunsplit

import httpx

from .isleyici import ApiHatasi

_YONLENDIRMELER = {301, 302, 303, 307, 308}
_UZANTILAR = {".wav", ".mp3", ".flac"}
_MIME_UZANTILARI = {
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/flac": ".flac",
    "audio/x-flac": ".flac",
}
_DRIVE_HOST = "drive.google.com"
_DRIVE_ID = re.compile(r"[A-Za-z0-9_-]+")
_MAX_HTML_BAYT = 1024 * 1024


def _hata(kod: str, mesaj: str, durum: int = 400) -> ApiHatasi:
    return ApiHatasi(durum, kod, mesaj)


def _drive_indirme_urlsi(url: str) -> str | None:
    parca = urlsplit(url)
    if (parca.hostname or "").lower() != _DRIVE_HOST:
        return None

    kimlik = None
    eslesme = re.match(r"^/file/d/([^/]+)", parca.path)
    if eslesme:
        kimlik = eslesme.group(1)
    elif parca.path.rstrip("/") in {"/open", "/uc"}:
        kimlik = dict(parse_qsl(parca.query)).get("id")

    if not kimlik or not _DRIVE_ID.fullmatch(kimlik):
        raise _hata("BAGLANTI_GECERSIZ", "Google Drive paylaşım bağlantısı geçersiz.")
    return "https://drive.google.com/uc?" + urlencode({"export": "download", "id": kimlik})


def _guvenli_https_url(url: str) -> str:
    try:
        parca = urlsplit(url)
        if (parca.scheme.lower() != "https" or not parca.hostname or parca.username
                or parca.password or parca.port not in (None, 443)):
            raise ValueError
        return urlunsplit(("https", parca.netloc, parca.path or "/", parca.query, ""))
    except ValueError as e:
        raise _hata("BAGLANTI_GECERSIZ", "Yalnızca geçerli HTTPS bağlantıları kabul edilir.") from e


async def _genel_ipleri_denetle(url: str, cozumle) -> None:
    host = urlsplit(url).hostname
    try:
        try:
            adres = ipaddress.ip_address(host)
            ipler = [adres]
        except ValueError:
            kayitlar = await asyncio.to_thread(cozumle, host)
            ipler = [
                ipaddress.ip_address(kayit[4][0] if isinstance(kayit, tuple) else kayit)
                for kayit in kayitlar
            ]
        if not ipler or any(not ip.is_global for ip in ipler):
            raise _hata("BAGLANTI_GECERSIZ", "Özel veya yerel ağ adreslerine bağlantı kurulamaz.")
    except ApiHatasi:
        raise
    except (OSError, ValueError, TypeError) as e:
        raise _hata("BAGLANTI_ERISILEMEDI", "Bağlantı adresi çözümlenemedi.", 502) from e


def _dns_coz(host: str):
    return socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)


class _DriveSayfasi(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.formlar = []
        self.baglantilar = []
        self.metin = []
        self._form = None

    def handle_starttag(self, etiket, attrs):
        attrs = dict(attrs)
        if etiket == "form":
            self._form = (attrs.get("action", ""), [])
            self.formlar.append(self._form)
        elif etiket == "input" and self._form is not None:
            ad = attrs.get("name")
            if ad and attrs.get("value") is not None:
                self._form[1].append((ad, attrs["value"]))
        elif etiket == "a" and attrs.get("href"):
            self.baglantilar.append(attrs["href"])

    def handle_endtag(self, etiket):
        if etiket == "form":
            self._form = None

    def handle_data(self, data):
        self.metin.append(data)


def _drive_onay_urlsi(html: bytes, url: str, kukiler) -> str | None:
    sayfa = _DriveSayfasi()
    sayfa.feed(html.decode("utf-8", errors="replace"))
    for action, alanlar in sayfa.formlar:
        if action and any(ad.lower() == "confirm" for ad, _ in alanlar):
            hedef = urljoin(url, action)
            parca = urlsplit(hedef)
            sorgu = parse_qsl(parca.query, keep_blank_values=True) + alanlar
            return urlunsplit((parca.scheme, parca.netloc, parca.path, urlencode(sorgu), ""))
    for link in sayfa.baglantilar:
        if "confirm=" in link:
            return urljoin(url, link)
    for ad, deger in kukiler.items():
        if ad.startswith("download_warning"):
            parca = urlsplit(url)
            sorgu = parse_qsl(parca.query, keep_blank_values=True)
            sorgu = [(k, v) for k, v in sorgu if k != "confirm"] + [("confirm", deger)]
            return urlunsplit((parca.scheme, parca.netloc, parca.path, urlencode(sorgu), ""))
    return None


def _drive_erisim_yok(html: bytes) -> bool:
    metin = html.decode("utf-8", errors="ignore").lower()
    return any(indicator in metin for indicator in (
        "you need access", "request access", "access denied", "sign in to continue",
        "file you have requested does not exist", "requested file does not exist",
    ))


def _dosya_adi(response: httpx.Response) -> str:
    icerik_duzeni = Message()
    icerik_duzeni["content-disposition"] = response.headers.get("content-disposition", "")
    ad = icerik_duzeni.get_filename()
    if not ad:
        ad = os.path.basename(urlsplit(str(response.url)).path)
    ad = ad or "ses"
    uzanti = os.path.splitext(ad)[1].lower()
    if not uzanti:
        uzanti = _MIME_UZANTILARI.get(response.headers.get("content-type", "").split(";", 1)[0].lower(), "")
        ad += uzanti
    if uzanti not in _UZANTILAR:
        raise _hata("BAGLANTI_GECERSIZ", "Bağlantı WAV, MP3 veya FLAC ses dosyasına işaret etmeli.")
    return os.path.basename(ad)


async def _yaniti_oku(response: httpx.Response, sinir: int, hedef: str) -> bytes | None:
    """Ses akışını sınıra kadar dosyaya yazar; HTML yanıtını küçük bellek sınırıyla döndürür."""
    html_icerik = response.headers.get("content-type", "").lower().startswith("text/html")
    yazilan = 0
    onizleme = bytearray()
    with open(hedef, "wb") as dosya:
        async for parca in response.aiter_bytes():
            yazilan += len(parca)
            if yazilan > sinir:
                raise _hata("BAGLANTI_COK_BUYUK", "Bağlantıdaki dosya yükleme sınırını aşıyor.", 413)
            if html_icerik:
                if len(onizleme) + len(parca) > _MAX_HTML_BAYT:
                    raise _hata("BAGLANTI_GECERSIZ", "Bağlantı doğrudan bir ses dosyası sunmuyor.")
                onizleme.extend(parca)
            else:
                dosya.write(parca)
    if html_icerik:
        return bytes(onizleme)
    with open(hedef, "rb") as dosya:
        baslangic = dosya.read(512).lstrip().lower()
    if baslangic.startswith((b"<!doctype html", b"<html", b"<head", b"<body")):
        return baslangic
    return None


async def indir(
    url: str,
    hedef_dizin: str,
    sinir: int,
    *,
    transport=None,
    cozumle=_dns_coz,
) -> tuple[str, str]:
    """Verilen HTTPS/Drive bağlantısını en çok 5 yönlendirmeyle indirir."""
    try:
        ilk_url = _guvenli_https_url(url.strip())
        drive_url = _drive_indirme_urlsi(ilk_url)
    except ApiHatasi:
        raise
    if drive_url:
        ilk_url = drive_url

    gecici_yol = None
    try:
        async with httpx.AsyncClient(
            transport=transport,
            follow_redirects=False,
            timeout=httpx.Timeout(60),
        ) as istemci:
            mevcut = ilk_url
            yonlendirme_sayisi = 0
            onay_sayisi = 0
            while True:
                mevcut = _guvenli_https_url(mevcut)
                await _genel_ipleri_denetle(mevcut, cozumle)
                try:
                    yanit = await istemci.send(
                        istemci.build_request("GET", mevcut), stream=True, follow_redirects=False
                    )
                except httpx.HTTPError as e:
                    raise _hata("BAGLANTI_ERISILEMEDI", "Ses bağlantısına erişilemedi.", 502) from e

                if yanit.status_code in _YONLENDIRMELER:
                    konum = yanit.headers.get("location")
                    await yanit.aclose()
                    if not konum or yonlendirme_sayisi >= 5:
                        raise _hata("BAGLANTI_ERISILEMEDI", "Bağlantı çok fazla yönlendirme içeriyor.", 502)
                    mevcut = urljoin(mevcut, konum)
                    yonlendirme_sayisi += 1
                    continue

                if yanit.status_code in (401, 403, 404) and drive_url:
                    await yanit.aclose()
                    raise _hata("DRIVE_ERISIM_YOK", "Google Drive dosyası herkese açık değil.", 403)
                if yanit.status_code < 200 or yanit.status_code >= 300:
                    await yanit.aclose()
                    raise _hata("BAGLANTI_ERISILEMEDI", "Ses bağlantısı dosyayı sunamadı.", 502)

                icerik_uzunlugu = yanit.headers.get("content-length")
                if icerik_uzunlugu and icerik_uzunlugu.isdigit() and int(icerik_uzunlugu) > sinir:
                    await yanit.aclose()
                    raise _hata("BAGLANTI_COK_BUYUK", "Bağlantıdaki dosya yükleme sınırını aşıyor.", 413)

                fd, gecici_yol = tempfile.mkstemp(prefix="baglanti-", dir=hedef_dizin)
                os.close(fd)
                try:
                    html = await _yaniti_oku(yanit, sinir, gecici_yol)
                    kukiler = dict(yanit.cookies.items())
                finally:
                    await yanit.aclose()

                if html is not None:
                    os.unlink(gecici_yol)
                    gecici_yol = None
                    if drive_url and _drive_erisim_yok(html):
                        raise _hata("DRIVE_ERISIM_YOK", "Google Drive dosyası herkese açık değil.", 403)
                    onay_url = _drive_onay_urlsi(html, str(yanit.url), kukiler) if drive_url else None
                    if onay_url and onay_sayisi < 2:
                        mevcut = onay_url
                        onay_sayisi += 1
                        continue
                    raise _hata("BAGLANTI_GECERSIZ", "Bağlantı doğrudan bir ses dosyası sunmuyor.")

                ad = _dosya_adi(yanit)
                return gecici_yol, ad
    except ApiHatasi:
        if gecici_yol:
            try:
                os.unlink(gecici_yol)
            except FileNotFoundError:
                pass
        raise
    except (httpx.HTTPError, OSError) as e:
        if gecici_yol:
            try:
                os.unlink(gecici_yol)
            except FileNotFoundError:
                pass
        raise _hata("BAGLANTI_ERISILEMEDI", "Ses bağlantısına erişilemedi.", 502) from e
