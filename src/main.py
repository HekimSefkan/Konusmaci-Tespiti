"""Komut satırı: python -m src.main <girdi_ses> -o <cikti.rttm> [--yontem ecapa|mfcc]

Varsayılan yöntem ECAPA. ECAPA'da hat, dev eğitim yarısında seçilen E4+E8+E7 yapılandırmasıyla
çalışır (src/varsayilanlar.json "hat": VAD eşiği 0,4, küme destek sınırı 4, sınır iyileştirme);
`--e4` Hafta 4'teki eski davranışı (E4) verir. Eşik verilmezse yöntemin ayarlanmış eşiği
(src/varsayilanlar.json) kullanılır; MFCC'de genel ölçek uygulanır ve hat eski (E4) davranışta kalır.

Çıkış kodları: 0 başarılı, 1 girdi hatası (bulunamadı/bozuk/desteklenmeyen), 2 iç hata.
"""
import argparse
import os
import sys
import time
import warnings

import numpy as np

from . import cikti, kumeleme, oznitelik, ses_girdi, sinir, vad, varsayilanlar

MIN_KONUSMA_SN = 1.5  # bundan kısa toplam konuşmada uyarı verilir
VARSAYILAN_YONTEM = "ecapa"


def kisa_konusma(bolgeler: list[tuple[float, float]]) -> bool:
    """Toplam konuşma MIN_KONUSMA_SN'den kısa mı (kümeleme atlanır, tek konuşmacı)."""
    return sum(b - a for a, b in bolgeler) < MIN_KONUSMA_SN


def hat_segmentleri(bolgeler, pencereler, X, konusmaci_sayisi=None, esik=None):
    """Sözleşmedeki varsayılan kümeleme hattı; imza ve çağrılar sabit kalır."""
    return _hat_segmentleri(bolgeler, pencereler, X, konusmaci_sayisi, esik, 0)


def _hat_segmentleri(bolgeler, pencereler, X, konusmaci_sayisi=None, esik=None,
                     min_destek_pencere: int = 0):
    """VAD bölgeleri, pencereler ve vektörlerden konuşmacı segmentlerini üretir.

    Konuşma yoksa []. Toplam konuşma MIN_KONUSMA_SN'den kısaysa kümeleme
    atlanır, her bölge "spk00" olur (pencereler ve X kullanılmaz). Aksi halde
    kumele + segmentleri_birlestir. main ve toplu çalıştırma aynı kuralı
    kullansın diye tek yerde durur.
    """
    if not bolgeler:
        return []
    if kisa_konusma(bolgeler):
        return [(a, b, "spk00") for a, b in bolgeler]
    if min_destek_pencere:
        etiketler = kumeleme.kumele_destekli(
            X, konusmaci_sayisi, esik, min_destek_pencere
        )
    else:
        etiketler = kumeleme.kumele(X, konusmaci_sayisi, esik)
    return cikti.segmentleri_birlestir(pencereler, etiketler)


ECAPA_ILERLEME_DILIMI = 64  # ilerleme verilirse ECAPA pencereleri bu kadarlık dilimlerle işlenir


def _ilerle(ilerleme, ad: str, oran: float, metin: str, **ek) -> None:
    if ilerleme is not None:
        ilerleme(ad, oran, metin, **ek)


def _vektorler_ilerlemeli(ses, sr, pencereler, yontem, ilerleme):
    """oznitelik.vektorler; ilerleme verilmişse ECAPA'yı dilimler halinde çalıştırıp her dilimden sonra bildirir.

    ilerleme None iken (varsayılan) tek çağrı yapılır, davranış değişmez. Dilimlerde toplu dolgu bileşimi
    değiştiği için vektörler yalnızca kayan nokta yuvarlaması kadar farklı olabilir.
    """
    if ilerleme is None:
        return oznitelik.vektorler(ses, sr, pencereler, yontem)
    toplam = len(pencereler)
    if yontem != "ecapa" or toplam <= ECAPA_ILERLEME_DILIMI:
        X = oznitelik.vektorler(ses, sr, pencereler, yontem)
        _ilerle(ilerleme, "oznitelik", 1.0, f"Ses izleri çıkarıldı ({toplam} pencere)")
        return X
    parcalar = []
    for i in range(0, toplam, ECAPA_ILERLEME_DILIMI):
        parcalar.append(oznitelik.vektorler(ses, sr, pencereler[i:i + ECAPA_ILERLEME_DILIMI], yontem))
        bitti = min(i + ECAPA_ILERLEME_DILIMI, toplam)
        _ilerle(ilerleme, "oznitelik", bitti / toplam, f"Ses izleri çıkarılıyor ({bitti}/{toplam} pencere)")
    return np.vstack(parcalar)


def hat_ayarlari(yontem: str = VARSAYILAN_YONTEM, konusmaci_sayisi: int | None = None, e4: bool = False,
                 **ustune) -> dict:
    """Hattın VAD, küme destek ve sınır iyileştirme ayarları: varsayilanlar.json'daki seçilen E4+E8+E7.

    Dönüş: {"silero_esik", "min_sessizlik_ms", "min_destek_pencere", "sinir_iyilestirme"} (``_hat_ayrintili``
    anahtar sözcükleri). e4=True ya da yöntem ECAPA değilse eski E4 davranışı (seçim yalnızca ECAPA
    için yapıldı). Konuşmacı sayısı verilmişse küme destek sınırı 0'dır (yalnızca otomatik kipte çalışır).
    ``ustune``: değeri None olmayan anahtarlar seçilen ayarın üstüne yazılır.
    """
    ayar = varsayilanlar.hat(e4=e4 or yontem != "ecapa")
    ayar = {a: ayar[a] for a in varsayilanlar.HAT_ALANLARI}
    for anahtar, deger in ustune.items():
        if anahtar not in ayar:
            raise ValueError(f"bilinmeyen hat ayarı {anahtar!r}")
        if deger is not None:
            ayar[anahtar] = deger
    if konusmaci_sayisi is not None:
        ayar["min_destek_pencere"] = 0
    return ayar


def segmentleri_kumele(bolgeler, pencereler, X, konusmaci_sayisi, esik, ses, sr,
                       yontem: str = VARSAYILAN_YONTEM, min_destek_pencere: int = 0,
                       sinir_iyilestirme: bool = False):
    """Kümeleme + (isteğe bağlı) küme destek sınırı ve sınır iyileştirme; hattın ve /yeniden'in ortak adımı."""
    if sinir_iyilestirme and X is not None and pencereler:
        if min_destek_pencere:
            etiketler = kumeleme.kumele_destekli(X, konusmaci_sayisi, esik, min_destek_pencere)
        else:
            etiketler = kumeleme.kumele(X, konusmaci_sayisi, esik)
        segmentler = cikti.segmentleri_birlestir(pencereler, etiketler)
        return sinir.sinirlari_iyilestir(
            ses, sr, pencereler, etiketler, segmentler, X if yontem == "ecapa" else None,
        )
    return _hat_segmentleri(bolgeler, pencereler, X, konusmaci_sayisi, esik, min_destek_pencere)


def _hat_ayrintili(girdi: str, yontem: str = VARSAYILAN_YONTEM, konusmaci_sayisi: int | None = None,
                   esik: float | None = None, maks_sure_sn: float | None = ses_girdi.MAKS_SURE_SN,
                   min_destek_pencere: int = 0, ilerleme=None,
                   sinir_iyilestirme: bool = False, silero_esik: float | None = None,
                   min_sessizlik_ms: int | None = None) -> dict:
    """Hattı çalıştırır; segmentlerle birlikte ara bilgileri de döndürür (dosya yazmaz).

    esik None ve konuşmacı sayısı verilmemişse yöntemin ayarlanmış eşiği
    (varsayilanlar.esik) kullanılır. MFCC vektörleri kümelemeden önce genel ölçekle
    standartlaştırılır (varsayilanlar.mfcc_olcek; yoksa ham MFCC ve uyarı).
    Dönüş: {"segmentler", "ses_sn", "ses", "sr", "bolgeler" (VAD), "pencereler", "X" (kümelenen
    vektörler; kısa/sessiz kayıtta None), "esik" (kullanılan; konuşmacı sayısı verildiyse None),
    "sureler": {"okuma", "vad", "oznitelik", "kumeleme"} (sn)}.
    Hata: FileNotFoundError, ValueError (ses_girdi.ses_yukle ile aynı).

    ilerleme (isteğe bağlı, varsayılan None): ``ilerleme(ad, oran, metin, **ek)``; ad "okuma", "vad",
    "oznitelik" veya "kumeleme", oran 0-1. VAD bitince ``ek = {"bolgeler": [...]}`` gelir. ECAPA'da
    pencereler ECAPA_ILERLEME_DILIMI'lik dilimlerle işlenir ve her dilimden sonra bildirilir.

    silero_esik ve min_sessizlik_ms (None ise vad.py varsayılanı) VAD ayarlarıdır. Bu işlev yalnızca
    verilen ayarı uygular; seçilen yapılandırmayı (varsayilanlar.hat) ``hat_ayarlari`` hazırlar.
    """
    if esik is None and konusmaci_sayisi is None:
        esik = varsayilanlar.esik(yontem)
    _ilerle(ilerleme, "okuma", 0.0, "Ses okunuyor")
    t0 = time.perf_counter()
    ses, sr = ses_girdi.ses_yukle(girdi, maks_sure_sn)
    t1 = time.perf_counter()
    _ilerle(ilerleme, "okuma", 1.0, "Ses okundu")
    _ilerle(ilerleme, "vad", 0.0, "Konuşma bölgeleri taranıyor")
    vad_ayar = {a: d for a, d in (("silero_esik", silero_esik), ("min_sessizlik_ms", min_sessizlik_ms))
                if d is not None}
    bolgeler = vad.konusma_bolgeleri(ses, sr, **vad_ayar)
    t2 = time.perf_counter()
    _ilerle(ilerleme, "vad", 1.0, f"{len(bolgeler)} konuşma bölgesi bulundu", bolgeler=list(bolgeler))
    pencereler, X = [], None
    if bolgeler and kisa_konusma(bolgeler):
        warnings.warn(f"{girdi}: konuşma {MIN_KONUSMA_SN} sn'den kısa; tek konuşmacı varsayıldı")
    elif bolgeler:
        pencereler = oznitelik.pencerele(bolgeler)
        _ilerle(ilerleme, "oznitelik", 0.0, "Ses izleri çıkarılıyor")
        X = _vektorler_ilerlemeli(ses, sr, pencereler, yontem, ilerleme)
        if yontem == "mfcc":
            olcek = varsayilanlar.mfcc_olcek()
            if olcek is None:
                warnings.warn("MFCC ölçeği src/varsayilanlar.json'da yok; ham MFCC kümeleniyor")
            X = oznitelik.olcekle(X, olcek)
    t3 = time.perf_counter()
    if not pencereler:  # konuşma yok ya da çok kısa: öznitelik aşaması atlandı
        _ilerle(ilerleme, "oznitelik", 1.0, "Ses izi çıkarılacak konuşma yok")
    _ilerle(ilerleme, "kumeleme", 0.0, "Konuşmacılar kümeleniyor")
    segmentler = segmentleri_kumele(
        bolgeler, pencereler, X, konusmaci_sayisi, esik, ses, sr, yontem,
        min_destek_pencere, sinir_iyilestirme,
    )
    t4 = time.perf_counter()
    _ilerle(ilerleme, "kumeleme", 1.0, "Kümeleme tamamlandı")
    sureler = {"okuma": t1 - t0, "vad": t2 - t1, "oznitelik": t3 - t2, "kumeleme": t4 - t3}
    return {"segmentler": segmentler, "ses_sn": len(ses) / sr, "ses": ses, "sr": sr, "bolgeler": bolgeler,
            "pencereler": pencereler, "X": X, "esik": None if konusmaci_sayisi is not None else esik,
            "sureler": sureler}


def hat_ayrintili(girdi: str, yontem: str = VARSAYILAN_YONTEM, konusmaci_sayisi: int | None = None,
                  esik: float | None = None, maks_sure_sn: float | None = ses_girdi.MAKS_SURE_SN) -> dict:
    """Public default pipeline; the established function signature is unchanged."""
    return _hat_ayrintili(girdi, yontem, konusmaci_sayisi, esik, maks_sure_sn, 0)


def segmentleri_hesapla(girdi: str, yontem: str = VARSAYILAN_YONTEM, konusmaci_sayisi: int | None = None,
                        esik: float | None = None, maks_sure_sn: float | None = ses_girdi.MAKS_SURE_SN
                        ) -> tuple[list[tuple[float, float, str]], float]:
    """Hattı çalıştırır (hat_ayrintili); dosya yazmadan (segmentler, ses süresi sn) döndürür.

    Hata: FileNotFoundError, ValueError (ses_girdi.ses_yukle ile aynı).
    """
    r = hat_ayrintili(girdi, yontem, konusmaci_sayisi, esik, maks_sure_sn)
    return r["segmentler"], r["ses_sn"]


def _segmentleri_hesapla_destekli(girdi, yontem, konusmaci_sayisi, esik, maks_sure_sn, min_destek_pencere,
                                  sinir_iyilestirme=False, silero_esik=None, min_sessizlik_ms=None):
    r = _hat_ayrintili(girdi, yontem, konusmaci_sayisi, esik, maks_sure_sn, min_destek_pencere,
                       sinir_iyilestirme=sinir_iyilestirme, silero_esik=silero_esik,
                       min_sessizlik_ms=min_sessizlik_ms)
    return r["segmentler"], r["ses_sn"]


def calistir(girdi: str, cikti_yolu: str, yontem: str, konusmaci_sayisi: int | None,
             esik: float | None = None, maks_sure_sn: float | None = ses_girdi.MAKS_SURE_SN,
             sinir_iyilestirme: bool = False) -> None:
    """Hattı sırayla çalıştırır (segmentleri_hesapla), RTTM yazar ve tabloyu basar."""
    if sinir_iyilestirme:
        r = _hat_ayrintili(girdi, yontem, konusmaci_sayisi, esik, maks_sure_sn, 0,
                           sinir_iyilestirme=True)
        _rttm_yaz_ve_goster(r["segmentler"], girdi, cikti_yolu)
    else:
        segmentler, _ = segmentleri_hesapla(girdi, yontem, konusmaci_sayisi, esik, maks_sure_sn)
        _rttm_yaz_ve_goster(segmentler, girdi, cikti_yolu)


def _rttm_yaz_ve_goster(segmentler, girdi, cikti_yolu):
    dosya_id = os.path.splitext(os.path.basename(girdi))[0]
    cikti.rttm_yaz(segmentler, dosya_id, cikti_yolu)
    if not segmentler:  # sessiz dosya: boş RTTM
        return
    print(cikti.tablo_yazdir(segmentler))
    print("Değişim noktaları (sn):", cikti.degisim_noktalari(segmentler))


def _calistir_destekli(girdi, cikti_yolu, yontem, konusmaci_sayisi, esik, maks_sure_sn,
                       min_destek_pencere, sinir_iyilestirme=False, silero_esik=None, min_sessizlik_ms=None):
    segmentler, _ = _segmentleri_hesapla_destekli(
        girdi, yontem, konusmaci_sayisi, esik, maks_sure_sn, min_destek_pencere, sinir_iyilestirme,
        silero_esik, min_sessizlik_ms,
    )
    _rttm_yaz_ve_goster(segmentler, girdi, cikti_yolu)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m src.main", description="Konuşmacı değişimi tespiti")
    ap.add_argument("girdi", help="girdi ses dosyası (wav/mp3/flac)")
    ap.add_argument("-o", "--cikti", required=True, help="çıktı .rttm yolu")
    ap.add_argument("--yontem", choices=["ecapa", "mfcc"], default=VARSAYILAN_YONTEM,
                    help="öznitelik yöntemi (varsayılan: ecapa)")
    ap.add_argument("--konusmaci-sayisi", type=int, default=None, help="biliniyorsa konuşmacı sayısı")
    ap.add_argument("--e4", action="store_true",
                    help="eski E4 davranışı: VAD eşiği 0,5, küme birleştirme ve sınır iyileştirme kapalı "
                         "(varsayılan: src/varsayilanlar.json'daki seçilen E4+E8+E7)")
    ap.add_argument("--min-destek-pencere", type=int, default=None,
                    help="otomatik kümelemede en çok bu pencereli kümeleri yakın ana kümeye birleştir "
                         "(0 kapalı; varsayılan: seçilen yapılandırma)")
    ap.add_argument("--sinir-iyilestirme", action=argparse.BooleanOptionalAction, default=None,
                    help="ECAPA ile konuşmacı değişim sınırlarını iyileştir (varsayılan: seçilen yapılandırma)")
    ap.add_argument("--silero-esik", type=float, default=None,
                    help="Silero VAD olasılık eşiği, 0-1 (varsayılan: seçilen yapılandırma)")
    ap.add_argument("--min-sessizlik-ms", type=int, default=None,
                    help="konuşma bölgelerini ayıran en kısa sessizlik, ms (varsayılan: seçilen yapılandırma)")
    ap.add_argument("--esik", type=float, default=None, help="AHC kosinüs mesafesi eşiği (verilmezse yönteme göre src/varsayilanlar.json)")
    ap.add_argument("--maks-sure", type=float, default=ses_girdi.MAKS_SURE_SN,
                    help=f"en uzun girdi süresi, sn (varsayılan {ses_girdi.MAKS_SURE_SN}; 0 = sınırsız)")
    a = ap.parse_args(argv)
    maks = a.maks_sure if a.maks_sure and a.maks_sure > 0 else None
    if a.min_destek_pencere is not None and a.min_destek_pencere < 0:
        ap.error("--min-destek-pencere sıfır veya pozitif olmalı")
    if a.min_destek_pencere and a.konusmaci_sayisi is not None:
        ap.error("--min-destek-pencere yalnızca otomatik konuşmacı sayısı kipinde kullanılabilir")
    if a.silero_esik is not None and not 0 <= a.silero_esik <= 1:
        ap.error("--silero-esik 0 ile 1 arasında olmalı")
    if a.min_sessizlik_ms is not None and a.min_sessizlik_ms < 0:
        ap.error("--min-sessizlik-ms negatif olamaz")
    ayar = hat_ayarlari(
        a.yontem, a.konusmaci_sayisi, a.e4, silero_esik=a.silero_esik, min_sessizlik_ms=a.min_sessizlik_ms,
        min_destek_pencere=a.min_destek_pencere, sinir_iyilestirme=a.sinir_iyilestirme,
    )
    try:
        oznitelik.cpu_yapilandir()
        _calistir_destekli(
            a.girdi, a.cikti, a.yontem, a.konusmaci_sayisi, a.esik, maks,
            ayar["min_destek_pencere"], ayar["sinir_iyilestirme"], ayar["silero_esik"],
            ayar["min_sessizlik_ms"],
        )
    except (FileNotFoundError, ValueError) as e:
        print(f"Girdi hatası ({a.girdi}): {e}", file=sys.stderr)
        return 1
    except Exception as e:
        print(f"İç hata: {type(e).__name__}: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
