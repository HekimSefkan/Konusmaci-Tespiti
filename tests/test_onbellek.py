"""src/onbellek.py: LRU, kayıt sayısı ve bayt sınırı, thread-safety, dosya özeti."""
import hashlib
import threading

import numpy as np
import pytest

from src import onbellek as onb


def kayit(mb: float = 0.001):
    return {"ses": np.zeros(int(mb * 1024 * 1024 / 4), dtype=np.float32), "sr": 16000}


def test_varsayilan_sinirlar():
    o = onb.HatOnbellegi()
    assert (o.en_cok_kayit, o.en_cok_bayt) == (4, int(1.5 * 1024 ** 3))


def test_koy_al_ve_en_az_kullanilan_atilir():
    o = onb.HatOnbellegi(en_cok_kayit=3, en_cok_bayt=10 ** 9)
    for ad in "abc":
        assert o.koy(ad, kayit())
    assert o.al("a") is not None  # a en yeni kullanılan oldu
    o.koy("d", kayit())
    assert "b" not in o and all(x in o for x in "acd") and len(o) == 3
    assert o.al("yok") is None


def test_en_cok_4_kayit():
    o = onb.HatOnbellegi()
    for i in range(10):
        o.koy(onb.anahtar(f"sha{i}", "ecapa"), kayit())
    assert len(o) == 4
    assert onb.anahtar("sha9", "ecapa") in o and onb.anahtar("sha5", "ecapa") not in o
    assert onb.anahtar("sha9", "mfcc") not in o  # yöntem anahtarın parçası


def test_bayt_siniri():
    o = onb.HatOnbellegi(en_cok_kayit=10, en_cok_bayt=int(2.5 * 1024 * 1024))
    for ad in "abc":
        o.koy(ad, kayit(1.0))
    assert len(o) == 2 and "a" not in o  # 3 MB sığmaz: en eski atıldı
    assert o.istatistik()["bayt"] <= o.en_cok_bayt
    assert o.koy("dev", kayit(5.0)) is False and "dev" not in o  # tek başına sınırı aşan saklanmaz
    assert len(o) == 2


def test_ayni_anahtar_degistirir_bayt_sayimi_dogru():
    o = onb.HatOnbellegi(en_cok_bayt=10 ** 9)
    o.koy("a", kayit(1.0))
    ilk = o.istatistik()["bayt"]
    o.koy("a", kayit(2.0))
    assert len(o) == 1 and o.istatistik()["bayt"] == pytest.approx(2 * ilk, rel=0.01)
    o.sil("a")
    assert o.istatistik() == {"kayit": 0, "bayt": 0}


def test_gecersiz_sinir():
    with pytest.raises(ValueError):
        onb.HatOnbellegi(en_cok_kayit=0)
    with pytest.raises(ValueError):
        onb.HatOnbellegi(en_cok_bayt=0)


def test_cok_iplikli_kullanim_tutarli_kalir():
    o = onb.HatOnbellegi(en_cok_kayit=4, en_cok_bayt=10 ** 9)
    hatalar = []

    def is_(n):
        try:
            for i in range(300):
                a = f"{n}-{i % 7}"
                o.koy(a, kayit())
                o.al(a)
                o.al(f"{(n + 1) % 8}-{i % 7}")
                if i % 11 == 0:
                    o.sil(a)
        except Exception as e:  # pragma: no cover
            hatalar.append(e)

    ipler = [threading.Thread(target=is_, args=(n,)) for n in range(8)]
    [t.start() for t in ipler]
    [t.join() for t in ipler]
    assert not hatalar
    ist = o.istatistik()
    assert ist["kayit"] <= 4 and ist["bayt"] == sum(onb.boyut(o.al(k)) for k in list(o._kayitlar))


def test_dosya_sha256(tmp_path):
    veri = b"merhaba" * 400_000
    p = tmp_path / "x.bin"
    p.write_bytes(veri)
    assert onb.dosya_sha256(str(p), blok=4096) == hashlib.sha256(veri).hexdigest()


def test_boyut():
    assert onb.boyut(np.zeros(100, np.float32)) == 400
    assert onb.boyut({"a": np.zeros(10, np.float64), "b": [(0.0, 1.0)] * 3}) >= 80
