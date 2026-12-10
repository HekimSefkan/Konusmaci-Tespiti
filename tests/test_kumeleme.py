"""src/kumeleme.py testleri (rastgele sentetik vektörler)."""
import time

import numpy as np
import pytest

from src import kumeleme

pytest.importorskip("scipy")


def _iki_kume(n=20, d=26, tohum=0):
    r = np.random.default_rng(tohum)
    merkez_a = r.normal(size=d)
    merkez_b = -merkez_a + r.normal(scale=0.3, size=d)  # ters yönde: kosinüs mesafesi büyük
    A = merkez_a + r.normal(scale=0.05, size=(n, d))
    B = merkez_b + r.normal(scale=0.05, size=(n, d))
    return np.vstack([A, B]).astype(np.float32)


def _agirlikli_baglanti_eski(X, agirliklar):
    X = np.asarray(X, dtype=np.float32)
    agirliklar = np.asarray(agirliklar, dtype=np.int64)
    n = len(X)
    Xn = X / np.maximum(np.linalg.norm(X, axis=1, keepdims=True), 1e-12)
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
            for c in np.flatnonzero(etkin):
                if c != a and c != b:
                    d = (agirlik_a * uzakliklar[a, c] + agirlik_b * uzakliklar[b, c]) / yeni_sayi
                    uzakliklar[a, c] = uzakliklar[c, a] = d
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


def test_iki_belirgin_kume_esikle():
    X = _iki_kume()
    et = kumeleme.kumele(X)
    assert et.shape == (40,) and et.dtype.kind == "i"
    assert len(set(et[:20])) == 1 and len(set(et[20:])) == 1 and et[0] != et[20]
    assert set(et.tolist()) == {0, 1}


def test_konusmaci_sayisi_ile():
    X = _iki_kume()
    et = kumeleme.kumele(X, konusmaci_sayisi=2)
    assert len(set(et[:20])) == 1 and len(set(et[20:])) == 1 and et[0] != et[20]
    et1 = kumeleme.kumele(X, konusmaci_sayisi=1)
    assert set(et1.tolist()) == {0}


def test_tek_konusmaci_tek_kume():
    r = np.random.default_rng(1)
    X = (r.normal(size=26) + r.normal(scale=0.05, size=(30, 26))).astype(np.float32)
    assert set(kumeleme.kumele(X).tolist()) == {0}


def test_esik_etkisi():
    X = _iki_kume()
    # Çok büyük eşik (> 2) her şeyi birleştirir, sıfır eşik neredeyse her noktayı ayırır.
    assert set(kumeleme.kumele(X, esik=2.1).tolist()) == {0}
    assert len(set(kumeleme.kumele(X, esik=0.0).tolist())) > 2


def test_kenar_durumlar():
    bos = kumeleme.kumele(np.zeros((0, 26), dtype=np.float32))
    assert bos.shape == (0,)
    assert kumeleme.kumele(np.ones((1, 26), dtype=np.float32)).tolist() == [0]
    with pytest.raises(ValueError):
        kumeleme.kumele(np.zeros(26, dtype=np.float32))
    with pytest.raises(ValueError):
        kumeleme.kumele(np.ones((3, 26), dtype=np.float32), konusmaci_sayisi=0)


def test_sifir_vektor_hata_vermez():
    X = _iki_kume()
    X[0] = 0
    et = kumeleme.kumele(X, konusmaci_sayisi=2)
    assert et.shape == (40,) and np.all(np.isfinite(et))


def test_etiketler_ilk_gorunme_sirasinda():
    X = _iki_kume()[::-1].copy()
    et = kumeleme.kumele(X)
    assert et[0] == 0


def test_iki_asamali_kumeleme_ayni_iki_kumeyi_bulur(monkeypatch):
    r = np.random.default_rng(42)
    merkezler = np.array([[1.0, 0.0, 0.0], [-1.0, 0.0, 0.0]])
    X = np.vstack([
        merkezler[i] + r.normal(scale=0.01, size=(100, 3))
        for i in range(2)
    ]).astype(np.float32)
    tek_asamali = kumeleme.kumele(X, esik=0.5)

    monkeypatch.setattr(kumeleme, "IKI_ASAMA_ESIK", 20)
    iki_asamali = kumeleme.kumele(X, esik=0.5)

    assert np.array_equal(iki_asamali, tek_asamali)


def test_agirlikli_baglanti_pencere_sayisiyla_uyumludur():
    from scipy.cluster.hierarchy import fcluster, linkage
    from scipy.spatial.distance import pdist

    merkezler = np.array([[1.0, 0.0], [0.8, 0.6], [-1.0, 0.0]], dtype=np.float32)
    agirliklar = np.array([4, 1, 1])
    agirlikli = kumeleme._agirlikli_baglanti(merkezler, agirliklar)
    yinelenen = np.repeat(merkezler, agirliklar, axis=0)
    tek_tek = linkage(pdist(yinelenen, metric="cosine"), method="average")

    agirlikli_etiket = fcluster(agirlikli, t=1.9, criterion="distance")
    tek_tek_etiket = fcluster(tek_tek, t=1.9, criterion="distance")
    assert agirlikli_etiket[0] == agirlikli_etiket[1]
    assert agirlikli_etiket[0] != agirlikli_etiket[2]
    assert len(set(tek_tek_etiket[:5])) == len(set(agirlikli_etiket[:2]))
    assert tek_tek_etiket[0] != tek_tek_etiket[-1]


def test_vektor_baglanti_eski_donguyle_ayni_agaci_verir():
    merkezler = np.array([
        [1.0, 0.0, 0.0],
        [0.8, 0.6, 0.0],
        [0.0, 1.0, 0.0],
        [-1.0, 0.0, 0.0],
        [0.0, -1.0, 0.0],
    ], dtype=np.float32)
    agirliklar = np.array([4, 1, 3, 2, 1])

    beklenen = _agirlikli_baglanti_eski(merkezler.copy(), agirliklar.copy())
    gercek = kumeleme._agirlikli_baglanti(merkezler, agirliklar)

    np.testing.assert_array_equal(gercek, beklenen)


def test_on_bin_pencerede_orneklemeli_kumeleme_bes_kumeyi_hizli_bulur(monkeypatch):
    rng = np.random.default_rng(42)
    merkezler = np.eye(8, dtype=np.float32)[:5]
    X = np.vstack([
        merkezler[i] + rng.normal(scale=0.01, size=(2000, 8))
        for i in range(5)
    ]).astype(np.float32)
    monkeypatch.setattr(kumeleme, "PARCACIK_EN_COK_PENCERE", 1)

    baslangic = time.perf_counter()
    etiketler = kumeleme.kumele(X, esik=0.2)
    gecen_saniye = time.perf_counter() - baslangic

    assert len(np.unique(etiketler)) == 5
    assert all(len(np.unique(etiketler[i * 2000:(i + 1) * 2000])) == 1 for i in range(5))
    assert gecen_saniye < 60


def test_tahmini_uzaklik_bellegi_asinca_anlasilir_hata(monkeypatch):
    monkeypatch.setattr(kumeleme, "AHC_BELLEK_LIMITI_BAYT", 1)

    with pytest.raises(ValueError, match="Kümeleme için yaklaşık .*Daha kısa kayıt deneyin"):
        kumeleme.kumele(np.ones((2, 3), dtype=np.float32))
