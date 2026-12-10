"""ECAPA tabanlı isteğe bağlı konuşmacı sınırı iyileştirme."""
import numpy as np

from . import oznitelik

ARALIK_SN = 1.0
PENCERE_SN = 0.5
ADIM_SN = 0.1
BELIRSIZLIK_FARKI = 0.05
_EPS = 1e-12


def sinirlari_iyilestir(
    ses: np.ndarray,
    sr: int,
    pencereler: list[tuple[float, float]],
    etiketler: np.ndarray,
    segmentler: list[tuple[float, float, str]],
    X: np.ndarray | None = None,
    belirsizlik_farki: float = BELIRSIZLIK_FARKI,
) -> list[tuple[float, float, str]]:
    """Örtüşen komşu konuşmacı segmentlerinin sınırını ECAPA ile daraltır.

    X, pencerelerle aynı sıradaki ECAPA gömmeleridir; verilmezse merkezleri
    oluşturmak için çıkarılır. Belirsiz veya geçişi desteklemeyen bölgeler korunur.
    """
    sonuc = [tuple(s) for s in segmentler]
    if len(sonuc) < 2 or not pencereler or len(etiketler) != len(pencereler):
        return sonuc
    if belirsizlik_farki < 0:
        raise ValueError("belirsizlik_farki negatif olamaz")
    etiketler = np.asarray(etiketler)
    if X is None:
        X = oznitelik.vektorler(ses, sr, pencereler, "ecapa")
    X = np.asarray(X, dtype=np.float64)
    if X.ndim != 2 or len(X) != len(pencereler):
        raise ValueError("ECAPA gömmeleri ile pencere sayısı eşit olmalı")
    normlar = np.maximum(np.linalg.norm(X, axis=1, keepdims=True), _EPS)
    Xn = X / normlar
    merkezler = {}
    for etiket in np.unique(etiketler):
        m = Xn[etiketler == etiket].mean(axis=0)
        merkezler[int(etiket)] = m / max(float(np.linalg.norm(m)), _EPS)

    agirliklar: dict[int, dict[str, float]] = {}
    for (bas, bit), etiket in zip(pencereler, etiketler):
        for a, b, konusmaci in sonuc:
            ortak = max(0.0, min(bit, b) - max(bas, a))
            if ortak:
                etiket_agirlik = agirliklar.setdefault(int(etiket), {})
                etiket_agirlik[konusmaci] = etiket_agirlik.get(konusmaci, 0.0) + ortak
    etiket_ad = {
        etiket: max(agirlik, key=agirlik.get)
        for etiket, agirlik in agirliklar.items() if agirlik
    }

    sure_sn = len(ses) / sr
    adim_sayisi = int(round(2 * ARALIK_SN / ADIM_SN))
    for i in range(len(sonuc) - 1):
        a, t, sol_ad = sonuc[i]
        sag_bas, b, sag_ad = sonuc[i + 1]
        if sol_ad == sag_ad or abs(t - sag_bas) > 1e-3:
            continue
        sol_etiketler = [k for k, ad in etiket_ad.items() if ad == sol_ad and k in merkezler]
        sag_etiketler = [k for k, ad in etiket_ad.items() if ad == sag_ad and k in merkezler]
        if not sol_etiketler or not sag_etiketler:
            continue
        sol = np.mean([merkezler[k] for k in sol_etiketler], axis=0)
        sag = np.mean([merkezler[k] for k in sag_etiketler], axis=0)
        sol /= max(float(np.linalg.norm(sol)), _EPS)
        sag /= max(float(np.linalg.norm(sag)), _EPS)
        merkez_zamanlari = [
            t - ARALIK_SN + j * ADIM_SN
            for j in range(adim_sayisi + 1)
            if PENCERE_SN / 2 <= t - ARALIK_SN + j * ADIM_SN <= sure_sn - PENCERE_SN / 2
        ]
        adaylar = [(round(z - PENCERE_SN / 2, 6), round(z + PENCERE_SN / 2, 6))
                   for z in merkez_zamanlari]
        if not adaylar:
            continue
        gomeler = np.asarray(oznitelik.vektorler(ses, sr, adaylar, "ecapa"), dtype=np.float64)
        if gomeler.ndim != 2 or len(gomeler) != len(adaylar) or gomeler.shape[1] != Xn.shape[1]:
            raise ValueError("Aday ECAPA gömmelerinin boyutu geçersiz")
        gomeler /= np.maximum(np.linalg.norm(gomeler, axis=1, keepdims=True), _EPS)
        fark = gomeler @ sol - gomeler @ sag
        atamalar = [sol_ad if d > belirsizlik_farki else sag_ad if d < -belirsizlik_farki else None
                    for d in fark]
        gecis = next(
            ((merkez_zamanlari[j] + merkez_zamanlari[j + 1]) / 2
             for j, (e1, e2) in enumerate(zip(atamalar, atamalar[1:]))
             if e1 == sol_ad and e2 == sag_ad),
            None,
        )
        if gecis is not None:
            gecis = min(max(gecis, max(t - ARALIK_SN, a)), min(t + ARALIK_SN, b))
            if a < gecis < b:
                sonuc[i] = (a, round(gecis, 3), sol_ad)
                sonuc[i + 1] = (round(gecis, 3), b, sag_ad)
    return sonuc
