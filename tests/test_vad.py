"""src/vad.py testleri. Silero VAD (torch + silero-vad) ister: Colab'da çalışır."""
import numpy as np
import pytest
import sys
import types

from src import vad

SR = 16000


@pytest.fixture
def silero():
    pytest.importorskip("torch")
    return pytest.importorskip("silero_vad")


def test_bos_ses():
    # model yüklenmeden döner: yerelde de çalışır
    assert vad.konusma_bolgeleri(np.zeros(0, dtype=np.float32), SR) == []


def test_parametreler_silero_gonderilir(monkeypatch):
    verilen = {}
    torch = types.ModuleType("torch")
    torch.from_numpy = lambda ses: ses
    silero = types.ModuleType("silero_vad")
    silero.get_speech_timestamps = lambda *a, **kw: verilen.update(kw) or []
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setitem(sys.modules, "silero_vad", silero)
    monkeypatch.setattr(vad, "_silero_modeli", lambda: object())

    vad.konusma_bolgeleri(np.ones(SR, dtype=np.float32), SR)
    assert verilen["threshold"] == vad.SILERO_ESIK
    assert verilen["min_speech_duration_ms"] == vad.MIN_KONUSMA_MS
    assert verilen["min_silence_duration_ms"] == vad.MIN_SESSIZLIK_MS

    vad.konusma_bolgeleri(np.ones(SR, dtype=np.float32), SR, 0.4, 120, 500)

    assert verilen["threshold"] == 0.4
    assert verilen["min_speech_duration_ms"] == 120
    assert verilen["min_silence_duration_ms"] == 500


def test_sessizlik_bos_liste(silero):
    assert vad.konusma_bolgeleri(np.zeros(3 * SR, dtype=np.float32), SR) == []


def test_cikti_sirali_ortusmeyen_ve_sinirlar_icinde(silero):
    r = np.random.default_rng(0)
    t = np.arange(6 * SR) / SR
    zarf = (np.sin(2 * np.pi * 0.5 * t) > 0).astype(np.float32)  # 1 sn ses, 1 sn sessizlik
    x = (zarf * (0.3 * np.sin(2 * np.pi * 180 * t) + 0.05 * r.normal(size=t.size))).astype(np.float32)
    b = vad.konusma_bolgeleri(x, SR)
    assert b == sorted(b)
    for (a1, b1), (a2, _) in zip(b, b[1:]):
        assert b1 < a2
    assert all(0 <= a < bb <= 6.0 for a, bb in b)
    assert vad._silero_modeli() is vad._silero_modeli()  # model bir kez yüklenir
