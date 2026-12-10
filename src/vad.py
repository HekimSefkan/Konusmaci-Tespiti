"""Konuşma etkinliği tespiti (VAD). Sahibi: Abdullah. Sözleşme: docs/arayuz.md

silero-vad ve torch fonksiyon içinde import edilir; model bir kez yüklenir.
"""
import numpy as np

MIN_KONUSMA_MS = 250
MIN_SESSIZLIK_MS = 300
SILERO_ESIK = 0.5

_model = None


def _silero_modeli():
    """Silero VAD modelini (ONNX) bir kez yükleyip saklar.

    onnx=True: Windows'ta ASCII dışı karakterli yollarda varsayılan model açılamıyor.
    """
    global _model
    if _model is None:
        from silero_vad import load_silero_vad

        _model = load_silero_vad(onnx=True)
    return _model


def konusma_bolgeleri(
    ses: np.ndarray,
    sr: int,
    silero_esik: float = SILERO_ESIK,
    min_konusma_ms: int = MIN_KONUSMA_MS,
    min_sessizlik_ms: int = MIN_SESSIZLIK_MS,
) -> list[tuple[float, float]]:
    """Konuşma bölgelerini bulur; Silero ayarları varsayılan olarak korunur.

    Girdi: ses (float32, (n_ornek,), [-1, 1]); sr (Hz, 16000).
           silero_esik: Silero olasılık eşiği (0-1); min_*_ms süreleri ms.
    Çıktı: [(baslangic_sn, bitis_sn), ...] saniye cinsinden, zamana göre sıralı,
           birbiriyle örtüşmeyen. Konuşma yoksa boş liste.
    """
    if not 0 <= silero_esik <= 1:
        raise ValueError(f"silero_esik 0 ile 1 arasında olmalı, verilen {silero_esik}")
    if min_konusma_ms < 0 or min_sessizlik_ms < 0:
        raise ValueError("min_konusma_ms ve min_sessizlik_ms negatif olamaz")
    ses = np.ascontiguousarray(ses, dtype=np.float32)
    if ses.size == 0:
        return []

    import torch
    from silero_vad import get_speech_timestamps

    zamanlar = get_speech_timestamps(
        torch.from_numpy(ses),
        _silero_modeli(),
        sampling_rate=sr,
        threshold=silero_esik,
        min_speech_duration_ms=min_konusma_ms,
        min_silence_duration_ms=min_sessizlik_ms,
    )  # örnek indisleri; saniyeye kendimiz çeviriyoruz (yuvarlama kaybı olmasın)

    bolgeler: list[tuple[float, float]] = []
    for t in sorted(zamanlar, key=lambda z: z["start"]):
        a, b = round(t["start"] / sr, 3), round(t["end"] / sr, 3)
        if b <= a:
            continue
        if bolgeler and a <= bolgeler[-1][1]:  # örtüşme/bitişiklik: birleştir
            bolgeler[-1] = (bolgeler[-1][0], max(bolgeler[-1][1], b))
        else:
            bolgeler.append((a, b))
    return bolgeler
