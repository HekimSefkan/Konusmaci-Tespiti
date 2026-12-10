"""Konuşmacı kümeleme. Sahibi: Cevat. Sözleşme: docs/arayuz.md"""
import numpy as np

from . import varsayilanlar

# Kosinüs mesafesi eşiği (0-2), Hafta 4'te VoxConverse dev eğitim yarısında yöntem
# başına ayarlandı (src/varsayilanlar.json). kumele yöntemi bilmediği için esik=None'da
# varsayılan yöntemin (ECAPA) eşiğini kullanır; MFCC için varsayilanlar.esik("mfcc").
VARSAYILAN_ESIK = varsayilanlar.esik("ecapa")

_EPS = 1e-12
IKI_ASAMA_ESIK = 4000
IKI_ASAMA_ORNEK_SINIRI = 3000
PARCACIK_EN_COK_PENCERE = 32
PARCACIK_MIN_BENZERLIK = 0.90
AHC_BELLEK_LIMITI_BAYT = 1024 ** 3


def _yeniden_numarala(etiketler: np.ndarray) -> np.ndarray:
    """Etiketleri ilk görünme sırasına göre 0..K-1 yapar."""
    eslesme: dict[int, int] = {}
    sonuc = np.empty(len(etiketler), dtype=int)
    for i, e in enumerate(etiketler):
        sonuc[i] = eslesme.setdefault(int(e), len(eslesme))
    return sonuc


def kumele(X: np.ndarray, konusmaci_sayisi: int | None = None, esik: float | None = None) -> np.ndarray:
    """Legacy public entry point: AHC clustering without support cleanup."""
    return _kumele(X, konusmaci_sayisi, esik, min_destek_pencere=0)


def kumele_destekli(
    X: np.ndarray,
    konusmaci_sayisi: int | None = None,
    esik: float | None = None,
    min_destek_pencere: int = 1,
) -> np.ndarray:
    """Opt-in AHC entry point with cleanup for low-support automatic clusters."""
    return _kumele(X, konusmaci_sayisi, esik, min_destek_pencere)


def _kumele(
    X: np.ndarray,
    konusmaci_sayisi: int | None,
    esik: float | None,
    min_destek_pencere: int,
) -> np.ndarray:
    """Pencere vektörlerini konuşmacılara kümeler (ortalama bağlantılı AHC, kosinüs mesafesi).

    Girdi: X, şekil (N, D), float32; konusmaci_sayisi: bilinen konuşmacı
           sayısı, None ise mesafe eşiğiyle otomatik kestirilir (tek konuşmacıda
           1 küme çıkabilir, TG-6); esik: AHC kosinüs mesafesi eşiği, None ise
           VARSAYILAN_ESIK. min_destek_pencere > 0 ise otomatik küme sayısı
           kipinde bu sayıda veya daha az pencereye dayanan kümeler, yalnızca
           en yakın ana küme merkezi mevcut AHC eşiği içindeyse ona katılır.
           Varsayılan 0 mevcut davranışı korur.
    Çıktı: etiketler, şekil (N,), int, değerler 0..K-1. N == 0 ise boş dizi,
           N == 1 ise [0].
    Hata: ValueError (X iki boyutlu değil veya konusmaci_sayisi < 1).
    """
    X = np.asarray(X, dtype=np.float32)
    if X.ndim != 2:
        raise ValueError(f"X iki boyutlu olmalı, şekil {X.shape}")
    if konusmaci_sayisi is not None and konusmaci_sayisi < 1:
        raise ValueError(f"konusmaci_sayisi >= 1 olmalı, verilen {konusmaci_sayisi}")
    if not isinstance(min_destek_pencere, (int, np.integer)) or min_destek_pencere < 0:
        raise ValueError(f"min_destek_pencere >= 0 tamsayı olmalı, verilen {min_destek_pencere}")
    if min_destek_pencere and konusmaci_sayisi is not None:
        raise ValueError("min_destek_pencere yalnızca otomatik konuşmacı sayısı kipinde kullanılabilir")
    n = X.shape[0]
    if n == 0:
        return np.zeros(0, dtype=int)
    if n == 1:
        return np.zeros(1, dtype=int)

    from scipy.cluster.hierarchy import fcluster

    parcacik_merkezleri = pencere_parcacik = agirliklar = secili_parcaciklar = None
    if n > IKI_ASAMA_ESIK:
        parcacik_merkezleri, pencere_parcacik, agirliklar = _parcacik_merkezleri(X)
        if len(parcacik_merkezleri) > IKI_ASAMA_ORNEK_SINIRI:
            secili_parcaciklar = np.linspace(
                0, len(parcacik_merkezleri) - 1, IKI_ASAMA_ORNEK_SINIRI, dtype=np.intp
            )
            Z = _agirlikli_baglanti(
                parcacik_merkezleri[secili_parcaciklar], agirliklar[secili_parcaciklar]
            )
        else:
            Z = _agirlikli_baglanti(parcacik_merkezleri, agirliklar)
    else:
        Z = _baglanti(X)
    if konusmaci_sayisi is not None:
        etiketler = fcluster(Z, t=konusmaci_sayisi, criterion="maxclust")
    else:
        t = VARSAYILAN_ESIK if esik is None else esik
        etiketler = fcluster(Z, t=t, criterion="distance")
    if n > IKI_ASAMA_ESIK:
        if secili_parcaciklar is None:
            etiketler = etiketler[pencere_parcacik]
        else:
            secili_etiketler = etiketler
            kumeler, parca_kume = np.unique(secili_etiketler, return_inverse=True)
            kum_merkezleri = np.zeros((len(kumeler), X.shape[1]), dtype=np.float32)
            secili_agirliklar = agirliklar[secili_parcaciklar].astype(np.float32)
            np.add.at(
                kum_merkezleri,
                parca_kume,
                parcacik_merkezleri[secili_parcaciklar] * secili_agirliklar[:, None],
            )
            kum_merkezleri /= np.maximum(
                np.linalg.norm(kum_merkezleri, axis=1, keepdims=True), _EPS
            )
            tum_merkezler = parcacik_merkezleri / np.maximum(
                np.linalg.norm(parcacik_merkezleri, axis=1, keepdims=True), _EPS
            )
            en_yakin_kume = np.argmax(tum_merkezler @ kum_merkezleri.T, axis=1)
            parcacik_etiketleri = kumeler[en_yakin_kume]
            etiketler = parcacik_etiketleri[pencere_parcacik]
    if min_destek_pencere:
        etiketler = _destek_kumelerini_birlestir(X, etiketler, min_destek_pencere, t)
    return _yeniden_numarala(etiketler)


def _parcacik_merkezleri(X: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Ardışık, yüksek benzerlikli pencereleri ağırlıklı merkezleriyle temsil eder."""
    X = np.asarray(X, dtype=np.float32)
    Xn = X / np.maximum(np.linalg.norm(X, axis=1, keepdims=True), _EPS)
    baslangiclar = [0]
    for i in range(1, len(Xn)):
        benzerlik = float(np.clip(Xn[i - 1] @ Xn[i], -1.0, 1.0))
        parca_boyutu = i - baslangiclar[-1]
        if benzerlik < PARCACIK_MIN_BENZERLIK or parca_boyutu >= PARCACIK_EN_COK_PENCERE:
            baslangiclar.append(i)
    sinirlar = baslangiclar + [len(Xn)]
    merkezler = np.empty((len(baslangiclar), X.shape[1]), dtype=np.float32)
    pencere_parcacik = np.empty(len(Xn), dtype=np.intp)
    agirliklar = np.empty(len(baslangiclar), dtype=np.int64)
    for p, (bas, son) in enumerate(zip(sinirlar, sinirlar[1:])):
        # Her pencere eşit ağırlıklıdır; parça merkezi pencere sayısı ağırlığını taşır.
        merkez = Xn[bas:son].mean(axis=0, dtype=np.float32)
        merkezler[p] = merkez / max(float(np.linalg.norm(merkez)), _EPS)
        pencere_parcacik[bas:son] = p
        agirliklar[p] = son - bas
    return merkezler, pencere_parcacik, agirliklar


def _ahc_bellek_tahmini_bayt(n: int) -> int:
    """Yoğun uzaklık, geçici matrisler ve hiyerarşi ağacı için üst bellek tahmini."""
    return int(n * n * 20)


def _ahc_bellek_kontrol(n: int) -> None:
    tahmini_bayt = _ahc_bellek_tahmini_bayt(n)
    if tahmini_bayt > AHC_BELLEK_LIMITI_BAYT:
        tahmini_mib = tahmini_bayt / (1024 ** 2)
        sinir_mib = AHC_BELLEK_LIMITI_BAYT / (1024 ** 2)
        raise ValueError(
            f"Kümeleme için yaklaşık {tahmini_mib:.0f} MiB bellek gerekiyor; "
            f"güvenli sınır {sinir_mib:.0f} MiB. Daha kısa kayıt deneyin."
        )


def _agirlikli_baglanti(X: np.ndarray, agirliklar: np.ndarray) -> np.ndarray:
    """Ortalama bağlantı AHC'sini, özgün pencere sayısı ağırlıklarıyla kurar."""
    X = np.asarray(X, dtype=np.float32)
    agirliklar = np.asarray(agirliklar, dtype=np.int64)
    n = len(X)
    _ahc_bellek_kontrol(n)
    Xn = X / np.maximum(np.linalg.norm(X, axis=1, keepdims=True), _EPS)
    uzakliklar = np.clip(1.0 - Xn @ Xn.T, 0.0, 2.0).astype(np.float32, copy=False)
    uzakliklar = (uzakliklar + uzakliklar.T) / 2
    np.fill_diagonal(uzakliklar, 0.0)

    etkin = np.ones(n, dtype=bool)
    dugum = np.arange(n, dtype=np.int64)
    sayilar = np.ones(n, dtype=np.int64)
    Z = np.zeros((n - 1, 4), dtype=np.float64)
    kalan = n
    zincir = []
    birlesme = 0
    while kalan > 1:
        if not zincir:
            zincir.append(int(np.flatnonzero(etkin)[0]))
        a = zincir[-1]
        adaylar = np.flatnonzero(etkin)
        adaylar = adaylar[adaylar != a]
        b = int(adaylar[np.argmin(uzakliklar[a, adaylar])])
        if len(zincir) > 1 and b == zincir[-2]:
            agirlik_a, agirlik_b = int(agirliklar[a]), int(agirliklar[b])
            yeni_sayi = int(sayilar[a] + sayilar[b])
            Z[birlesme] = (dugum[a], dugum[b], uzakliklar[a, b], yeni_sayi)
            idx = np.flatnonzero(etkin)
            idx = idx[(idx != a) & (idx != b)]
            d = (agirlik_a * uzakliklar[a, idx] + agirlik_b * uzakliklar[b, idx]) / yeni_sayi
            uzakliklar[a, idx] = uzakliklar[idx, a] = d
            etkin[b] = False
            agirliklar[a] = yeni_sayi
            sayilar[a] = yeni_sayi
            dugum[a] = n + birlesme
            kalan -= 1
            birlesme += 1
            zincir.clear()
        else:
            zincir.append(b)
    return Z


def _destek_kumelerini_birlestir(
    X: np.ndarray, etiketler: np.ndarray, en_cok_pencere: int, esik: float
) -> np.ndarray:
    """Küçük destekli kümeleri en yakın uygun ana küme merkezine bağlar.

    Yalnızca başlangıçta en çok ``en_cok_pencere`` örneği olan kümeler ele
    alınır. Hedefler daha büyük kümelerdir ve her birinin L2-normalize edilmiş
    vektör merkezi kullanılır. En yakın merkezle kosinüs mesafesi ``esik``
    değerini aşarsa küme korunur. En az iki küme ve bir hedef bulunmadıkça
    etiketler değişmez.
    """
    etiketler = np.asarray(etiketler, dtype=int).copy()
    X = np.asarray(X, dtype=np.float64)
    Xn = X / np.maximum(np.linalg.norm(X, axis=1, keepdims=True), _EPS)
    kume, sayi = np.unique(etiketler, return_counts=True)
    sayilar = dict(zip(kume.tolist(), sayi.tolist()))
    kucukler = [int(k) for k in kume if sayilar[int(k)] <= en_cok_pencere]
    ana_kumeler = [int(k) for k in kume if sayilar[int(k)] > en_cok_pencere]
    if not kucukler or not ana_kumeler:
        return etiketler

    merkezler = {}
    for k in kume:
        m = Xn[etiketler == k].mean(axis=0)
        merkezler[int(k)] = m / max(float(np.linalg.norm(m)), _EPS)

    for k in kucukler:
        hedef = min(
            ana_kumeler,
            key=lambda h: float(np.clip(1.0 - merkezler[k] @ merkezler[h], 0.0, 2.0)),
        )
        uzaklik = float(np.clip(1.0 - merkezler[k] @ merkezler[hedef], 0.0, 2.0))
        if uzaklik <= esik:
            etiketler[etiketler == k] = hedef
    return etiketler


def _baglanti(X: np.ndarray) -> np.ndarray:
    """L2 normalizasyonu + kosinüs mesafesi + ortalama bağlantı ağacı (N >= 2).

    Eşik taramasında ağaç kayıt başına bir kez kurulup her eşikte yalnızca
    kesilsin diye ayrı tutulur.
    """
    from scipy.cluster.hierarchy import linkage
    from scipy.spatial.distance import squareform

    X = np.asarray(X, dtype=np.float32)
    _ahc_bellek_kontrol(len(X))
    # Sıfır vektör sıfır kalır (her şeye mesafesi 1 olur).
    Xn = X / np.maximum(np.linalg.norm(X, axis=1, keepdims=True), _EPS)
    D = np.clip(1.0 - Xn @ Xn.T, 0.0, 2.0).astype(np.float32, copy=False)  # kosinüs mesafesi
    D = (D + D.T) / 2
    np.fill_diagonal(D, 0.0)
    return linkage(squareform(D, checks=False), method="average")
