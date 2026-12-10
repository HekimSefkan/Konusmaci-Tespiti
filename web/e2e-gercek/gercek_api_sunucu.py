"""Playwright uçtan uca testleri için gerçek FastAPI katmanını (src/api) sahte hatla açar.

MSW yoktur: tarayıcı, derlenmiş arayüzü (web/dist) ve /api uçlarını bu sunucudan alır.
Model, GPU, veri indirme ve internet gerekmez; hat, tests/api_yardimci.py içindeki SahteHat'tir
(src/api testlerinin kullandığı işleyici). Örnek sesler her açılışta geçici bir klasöre üretilir.

Kullanım (web/ klasöründen): python e2e-gercek/gercek_api_sunucu.py --port 7861
"""
import argparse
import os
import sys
import tempfile

KOK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for yol in (KOK, os.path.join(KOK, "tests")):
    if yol not in sys.path:
        sys.path.insert(0, yol)

DEMO_SIFRESI = "demo-giris"


def uygulama_kur(gecici: str, bekleme_sn: float = 1.5):
    from api_yardimci import SahteHat, wav_baytlari
    from src.api.web import birlesik_uygulama

    ornek_dizini = os.path.join(gecici, "ornekler")
    os.makedirs(ornek_dizini, exist_ok=True)
    # abjxc_tam: data/sample/abjxc_tam.rttm ile aynı ad → "referanslı" (doğruluk ölçüleri dolar)
    for ad in ("abjxc_tam", "kisa_toplanti"):
        with open(os.path.join(ornek_dizini, f"{ad}.wav"), "wb") as f:
            f.write(wav_baytlari(8.0))

    return birlesik_uygulama(
        dist=os.path.join(KOK, "web", "dist"),
        klasik=False,
        hat=SahteHat(bekleme_sn=bekleme_sn),
        isinma=None,
        sifre=DEMO_SIFRESI,
        ornek_dizini=ornek_dizini,
        cors_kaynaklari=[],
        kok_dizin=os.path.join(gecici, "api"),
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=7861)
    ap.add_argument("--bekleme", type=float, default=1.5, help="sahte hattın yapay gecikmesi (sn)")
    a = ap.parse_args()

    import uvicorn

    with tempfile.TemporaryDirectory(prefix="kt_e2e_") as gecici:
        uvicorn.run(uygulama_kur(gecici, a.bekleme), host=a.host, port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
