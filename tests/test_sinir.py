import numpy as np

from src import sinir


def _durum():
    pencereler = [(0.5, 2.0), (2.0, 3.5), (6.5, 8.0), (8.0, 9.5)]
    etiketler = np.array([0, 0, 1, 1])
    X = np.array([[1.0, 0.0], [1.0, 0.0], [0.0, 1.0], [0.0, 1.0]])
    segmentler = [(0.0, 5.4, "spk00"), (5.4, 10.0, "spk01")]
    return pencereler, etiketler, X, segmentler


def test_sinir_embedding_gecisini_takip_eder(monkeypatch):
    pencereler, etiketler, X, segmentler = _durum()

    def vektorler(_ses, _sr, adaylar, _yontem):
        return np.array([[1.0, 0.0] if (a + b) / 2 < 5.0 else [0.0, 1.0] for a, b in adaylar])

    monkeypatch.setattr(sinir.oznitelik, "vektorler", vektorler)
    sonuc = sinir.sinirlari_iyilestir(
        np.zeros(10 * 16000, dtype=np.float32), 16000, pencereler, etiketler, segmentler, X,
    )

    assert sonuc[0][1] == sonuc[1][0] == 4.95


def test_belirsiz_embedding_siniri_degistirmez(monkeypatch):
    pencereler, etiketler, X, segmentler = _durum()
    monkeypatch.setattr(
        sinir.oznitelik, "vektorler",
        lambda _ses, _sr, adaylar, _yontem: np.tile([1.0, 1.0], (len(adaylar), 1)),
    )

    sonuc = sinir.sinirlari_iyilestir(
        np.zeros(10 * 16000, dtype=np.float32), 16000, pencereler, etiketler, segmentler, X,
    )

    assert sonuc == segmentler
