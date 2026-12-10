"""Ayarlanmış varsayılanlar: src/varsayilanlar.json. Sözleşme: docs/arayuz.md (3.12)

Eğitim yarısında seçilen AHC eşikleri (yöntem başına) ve genel MFCC ölçeği tek
dosyada durur; tek dosyalık komut (src.main), kumeleme.VARSAYILAN_ESIK ve toplu
çalıştırmanın --esikler verilmediği durum bunları kullanır.
Hat yapılandırması (VAD eşiği, küme destek sınırı, sınır iyileştirme) da burada dondurulur:
``hat()`` seçilen E4+E8+E7'yi, ``hat(e4=True)`` eski E4 davranışını verir.
Yalnızca standart kütüphane.
"""
import json
import os

DOSYA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "varsayilanlar.json")
YONTEMLER = ("mfcc", "ecapa")
MFCC_BOYUT = 26
HAT_ALANLARI = {"silero_esik": float, "min_sessizlik_ms": int, "min_destek_pencere": int,
                "sinir_iyilestirme": bool}

_veri: dict | None = None


def yukle() -> dict:
    """varsayilanlar.json'u bir kez okur, denetler ve döndürür.

    Hata: ValueError (eksik yöntem eşiği, pozitif olmayan eşik, mfcc_olcek biçimi bozuk).
    """
    global _veri
    if _veri is None:
        with open(DOSYA, encoding="utf-8") as f:
            veri = json.load(f)
        esikler = veri.get("esik") or {}
        for y in YONTEMLER:
            if not isinstance(esikler.get(y), (int, float)) or esikler[y] <= 0:
                raise ValueError(f"{DOSYA}: '{y}' için geçerli eşik yok")
        olcek = veri.get("mfcc_olcek")
        if olcek is not None:
            if (len(olcek.get("ortalama", [])) != MFCC_BOYUT or len(olcek.get("std", [])) != MFCC_BOYUT
                    or min(olcek["std"]) <= 0):
                raise ValueError(f"{DOSYA}: mfcc_olcek {MFCC_BOYUT} ortalama ve {MFCC_BOYUT} pozitif std içermeli")
        for anahtar in ("hat", "hat_e4"):
            _hat_denetle(veri.get(anahtar), anahtar)
        _veri = veri
    return _veri


def _hat_denetle(blok, anahtar: str) -> None:
    if not isinstance(blok, dict):
        raise ValueError(f"{DOSYA}: '{anahtar}' bloğu yok")
    for alan, tur in HAT_ALANLARI.items():
        deger = blok.get(alan)
        if tur is bool:
            gecerli = isinstance(deger, bool)
        elif tur is float:
            gecerli = isinstance(deger, (int, float)) and not isinstance(deger, bool) and 0 <= deger <= 1
        else:
            gecerli = isinstance(deger, int) and not isinstance(deger, bool) and deger >= 0
        if not gecerli:
            raise ValueError(f"{DOSYA}: '{anahtar}.{alan}' geçerli değil ({deger!r})")


def esik(yontem: str) -> float:
    """Yöntemin ayarlanmış AHC eşiği. Hata: ValueError (bilinmeyen yöntem)."""
    if yontem not in YONTEMLER:
        raise ValueError(f"bilinmeyen yöntem {yontem!r} ({', '.join(YONTEMLER)})")
    return float(yukle()["esik"][yontem])


def mfcc_olcek() -> dict | None:
    """Genel MFCC ölçeği ({"ortalama", "std", ...}); henüz doldurulmadıysa None."""
    return yukle().get("mfcc_olcek")


def hat(e4: bool = False) -> dict:
    """Hat yapılandırması: {"ad", "silero_esik", "min_sessizlik_ms", "min_destek_pencere", "sinir_iyilestirme"}.

    Varsayılan seçilen E4+E8+E7 (varsayilanlar.json "hat"); e4=True eski davranış (VAD eşiği 0,5, destek
    sınırı yok, sınır iyileştirme kapalı). Dönen sözlük kopyadır; değiştirmek dosyayı etkilemez.
    """
    blok = yukle()["hat_e4" if e4 else "hat"]
    return {"ad": blok.get("ad", "E4" if e4 else "E4+E8+E7"), **{a: blok[a] for a in HAT_ALANLARI}}
