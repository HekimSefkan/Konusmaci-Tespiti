"""src/oznitelik.py testleri. pencerele saf Python; vektorler librosa/speechbrain ister (Colab)."""
import builtins
import sys
import types
from contextlib import nullcontext

import numpy as np
import pytest

from src import oznitelik


# --- CPU iş parçacıkları (PyTorch ayarları sahtelenir) --------------------

def _sahte_torch(monkeypatch, cuda=False):
    torch = types.ModuleType("torch")
    torch.cuda = types.SimpleNamespace(is_available=lambda: cuda)
    torch.threads = 1
    torch.interop_threads = 1
    torch.set_num_threads = lambda n: setattr(torch, "threads", n)
    torch.set_num_interop_threads = lambda n: setattr(torch, "interop_threads", n)
    torch.get_num_threads = lambda: torch.threads
    torch.get_num_interop_threads = lambda: torch.interop_threads
    monkeypatch.setitem(sys.modules, "torch", torch)
    return torch


@pytest.mark.parametrize(("cpu_count", "beklenen"), [(8, 4), (2, 2), (None, 1)])
def test_cpu_yapilandir_varsayilan_silero_aktarimindan_sonra(monkeypatch, cpu_count, beklenen):
    monkeypatch.setattr(oznitelik, "_cpu_yapilandirildi", False)
    monkeypatch.delenv("KT_ECAPA_CPU_THREADS", raising=False)
    monkeypatch.delenv("KT_ECAPA_CPU_INTEROP_THREADS", raising=False)
    monkeypatch.setattr(oznitelik.os, "cpu_count", lambda: cpu_count)
    torch = _sahte_torch(monkeypatch)
    sira = []
    import_ = builtins.__import__

    def izlenen_import(ad, *args, **kwargs):
        sonuc = import_(ad, *args, **kwargs)
        if ad == "silero_vad":
            sira.append("silero_vad")
        return sonuc

    monkeypatch.setitem(sys.modules, "silero_vad", types.ModuleType("silero_vad"))
    monkeypatch.setattr(builtins, "__import__", izlenen_import)
    onceki_set = torch.set_num_threads

    def izlenen_ayar(sayi):
        sira.append(f"threads:{sayi}")
        onceki_set(sayi)

    torch.set_num_threads = izlenen_ayar

    assert oznitelik.cpu_yapilandir() == {"threads": beklenen, "interop_threads": 1}
    assert sira == ["silero_vad", f"threads:{beklenen}"]


def test_cpu_yapilandir_ortam_degerlerini_kullanir(monkeypatch):
    monkeypatch.setattr(oznitelik, "_cpu_yapilandirildi", False)
    monkeypatch.setenv("KT_ECAPA_CPU_THREADS", "2")
    monkeypatch.setenv("KT_ECAPA_CPU_INTEROP_THREADS", "3")
    torch = _sahte_torch(monkeypatch)
    monkeypatch.setitem(sys.modules, "silero_vad", types.ModuleType("silero_vad"))

    assert oznitelik.cpu_yapilandir() == {"threads": 2, "interop_threads": 3}
    assert torch.threads == 2
    assert torch.interop_threads == 3


def test_cpu_yapilandir_cuda_varken_torch_ayarlarini_degistirmez(monkeypatch):
    monkeypatch.setattr(oznitelik, "_cpu_yapilandirildi", False)
    monkeypatch.setenv("KT_ECAPA_CPU_THREADS", "2")
    torch = _sahte_torch(monkeypatch, cuda=True)
    monkeypatch.delitem(sys.modules, "silero_vad", raising=False)

    assert oznitelik.cpu_yapilandir() is None
    assert torch.threads == 1
    assert "silero_vad" not in sys.modules


def test_cpu_yapilandir_torch_yoksa_none_doner(monkeypatch):
    monkeypatch.setattr(oznitelik, "_cpu_yapilandirildi", False)
    monkeypatch.delitem(sys.modules, "torch", raising=False)
    import_ = builtins.__import__

    def torch_yok(ad, *args, **kwargs):
        if ad == "torch":
            raise ImportError("torch kurulu değil")
        return import_(ad, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", torch_yok)

    assert oznitelik.cpu_yapilandir() is None


# --- pencerele (yerelde çalışır) -----------------------------------------

def test_bos_girdi():
    assert oznitelik.pencerele([]) == []


def test_kisa_bolge_tek_pencere():
    assert oznitelik.pencerele([(2.0, 3.0)]) == [(2.0, 3.0)]
    assert oznitelik.pencerele([(2.0, 3.5)]) == [(2.0, 3.5)]  # tam pencere_sn


def test_tam_bolunen_bolge():
    assert oznitelik.pencerele([(0.0, 3.0)]) == [(0.0, 1.5), (0.75, 2.25), (1.5, 3.0)]


def test_kuyruk_sona_hizalanir_ve_siniri_asmaz():
    p = oznitelik.pencerele([(0.0, 3.4)])
    assert p == [(0.0, 1.5), (0.75, 2.25), (1.5, 3.0), (1.9, 3.4)]
    assert all(b <= 3.4 for _, b in p)


def test_cok_bolge_sinir_asmaz_ve_sirali():
    bolgeler = [(10.0, 12.2), (0.3, 4.0), (5.0, 5.4)]
    p = oznitelik.pencerele(bolgeler)
    assert p == sorted(p)
    for a, b in p:
        assert any(ba - 1e-9 <= a and b <= bb + 1e-9 for ba, bb in bolgeler)
        assert b - a <= 1.5 + 1e-9
    # her bölgenin başı ve sonu kapsanır
    for ba, bb in bolgeler:
        assert any(abs(a - ba) < 1e-9 for a, _ in p) and any(abs(b - bb) < 1e-9 for _, b in p)


def test_parametre_hatalari():
    with pytest.raises(ValueError):
        oznitelik.pencerele([(0, 3)], pencere_sn=0)
    with pytest.raises(ValueError):
        oznitelik.pencerele([(0, 3)], kaydirma_sn=-1)


def test_bilinmeyen_yontem_ve_bos_pencere():
    ses = np.zeros(16000, dtype=np.float32)
    with pytest.raises(ValueError):
        oznitelik.vektorler(ses, 16000, [(0, 1)], yontem="xvector")
    assert oznitelik.vektorler(ses, 16000, [], "mfcc").shape == (0, 26)
    assert oznitelik.vektorler(ses, 16000, [], "ecapa").shape == (0, 192)


# --- genel ölçek (yerelde çalışır) ----------------------------------------

def test_olcek_hesapla_ve_olcekle():
    r = np.random.default_rng(0)
    A = r.normal(5.0, 2.0, size=(300, 26))
    B = r.normal(5.0, 2.0, size=(200, 26))
    olcek = oznitelik.olcek_hesapla([A, np.zeros((0, 26)), B])
    assert olcek["pencere_sayisi"] == 500 and len(olcek["ortalama"]) == 26
    Z = oznitelik.olcekle(np.vstack([A, B]), olcek)
    assert Z.dtype == np.float32
    assert np.allclose(Z.mean(axis=0), 0, atol=1e-4) and np.allclose(Z.std(axis=0), 1, atol=1e-3)
    # kayıt başına değil, genel: tek kaydın ortalaması sıfırlanmaz
    tek = oznitelik.olcekle(A + 3.0, olcek)
    assert tek.mean() > 1.0
    assert oznitelik.olcekle(A, None) is not None and np.allclose(oznitelik.olcekle(A, None), A)
    sabit = oznitelik.olcek_hesapla([np.ones((10, 26))])  # std 0 -> alt sınır, bölme hatası yok
    assert np.all(np.isfinite(oznitelik.olcekle(np.ones((3, 26)), sabit)))
    with pytest.raises(ValueError):
        oznitelik.olcek_hesapla([np.zeros((0, 26))])


# --- vektorler (librosa / speechbrain: Colab) -----------------------------

def _sentetik(sure_sn=4.0, sr=16000):
    t = np.arange(int(sure_sn * sr)) / sr
    r = np.random.default_rng(0)
    return (0.1 * np.sin(2 * np.pi * 220 * t) + 0.01 * r.normal(size=t.size)).astype(np.float32)


def test_mfcc_vektorleri():
    pytest.importorskip("librosa")
    ses = _sentetik()
    p = oznitelik.pencerele([(0.0, 4.0)])
    X = oznitelik.vektorler(ses, 16000, p, "mfcc")
    assert X.shape == (len(p), 26) and X.dtype == np.float32 and np.all(np.isfinite(X))


def test_ecapa_vektorleri():
    pytest.importorskip("torch")
    pytest.importorskip("torchaudio")
    from src.uyumluluk import speechbrain_hazirla

    speechbrain_hazirla()  # importorskip speechbrain'i içe aktarır: yama önce gelmeli
    pytest.importorskip("speechbrain")
    ses = _sentetik()
    p = oznitelik.pencerele([(0.0, 4.0)]) + [(3.9, 4.0)]  # farklı uzunluklar: toplu dolgu
    X = oznitelik.vektorler(ses, 16000, p, "ecapa")
    assert X.shape == (len(p), 192) and X.dtype == np.float32 and np.all(np.isfinite(X))
    assert oznitelik.ecapa_modeli() is oznitelik.ecapa_modeli()  # bir kez yüklenir


@pytest.mark.parametrize(("cihaz", "adet", "beklenen", "karisim_adedi"), [
    ("cpu", 33, [32, 1], 0),
    ("cuda", 129, [128, 1], 2),
])
def test_ecapa_toplu_boyutu_ve_gpu_autocast(monkeypatch, cihaz, adet, beklenen, karisim_adedi):
    class Tensor:
        def __init__(self, veri):
            self.veri = np.asarray(veri)

        def __array__(self, dtype=None):
            return np.asarray(self.veri, dtype=dtype)

        def __setitem__(self, anahtar, deger):
            self.veri[anahtar] = np.asarray(deger)

        def __len__(self):
            return len(self.veri)

        def to(self, _cihaz):
            return self

        def squeeze(self, eksen):
            return Tensor(self.veri.squeeze(axis=eksen))

        def cpu(self):
            return self

        def numpy(self):
            return self.veri

    toplu_boyutlari = []
    karisimlar = []

    class Model:
        mods = types.SimpleNamespace(
            parameters=lambda: iter([types.SimpleNamespace(device=types.SimpleNamespace(type=cihaz))])
        )

        def encode_batch(self, dalga, _uzunluk):
            toplu_boyutlari.append(len(dalga))
            return Tensor(np.ones((len(dalga), 1, 192), dtype=np.float32))

    torch = types.ModuleType("torch")
    torch.float16 = "float16"
    torch.zeros = lambda *shape: Tensor(np.zeros(shape, dtype=np.float32))
    torch.from_numpy = Tensor
    torch.no_grad = nullcontext
    torch.autocast = lambda **kwargs: (karisimlar.append(kwargs) or nullcontext())
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setattr(oznitelik, "ecapa_modeli", lambda: Model())

    X = oznitelik._ecapa_gomme([np.ones(8, dtype=np.float32) for _ in range(adet)])

    assert X.shape == (adet, 192) and X.dtype == np.float32
    assert toplu_boyutlari == beklenen
    assert len(karisimlar) == karisim_adedi
    if cihaz == "cuda":
        assert all(k == {"device_type": "cuda", "dtype": "float16"} for k in karisimlar)
