"""notebooks/web_demo.ipynb: geçerli JSON, derlenebilir kod hücreleri ve güvenlik/sözleşme güvenceleri."""
import ast
import json
import os

import pytest

YOL = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "notebooks", "web_demo.ipynb")


@pytest.fixture(scope="module")
def defter():
    with open(YOL, encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture(scope="module")
def kod(defter):
    return "\n\n".join("".join(h["source"]) for h in defter["cells"] if h["cell_type"] == "code")


def test_gecerli_defter_ve_kod_derlenir(defter):
    assert defter["nbformat"] == 4
    kodlar = [h for h in defter["cells"] if h["cell_type"] == "code"]
    assert len(kodlar) >= 5
    for h in kodlar:
        ast.parse("".join(h["source"]))  # sihirli komut (! / %) kullanılmaz
        assert h["outputs"] == [] and h["execution_count"] is None  # çıktısız kayıt
    kimlikler = [h["id"] for h in defter["cells"]]
    assert len(kimlikler) == len(set(kimlikler))


def test_gpu_kontrolu_ve_buyuk_uyari(kod):
    assert "nvidia-smi" in kod and "GPU YOK" in kod and "font-size:30px" in kod


def test_demo_sifresi_gizli_anahtarlardan_okunur_ve_yazdirilmaz(kod):
    assert 'userdata.get("KT_DEMO_SIFRE")' in kod
    assert 'os.environ["KT_DEMO_SIFRE"] = sifre' in kod
    assert "print(sifre" not in kod and "{sifre" not in kod
    assert "KILITSIZ_ACIK = False" in kod  # şifresiz tünel varsayılan olarak kapalı
    assert "raise RuntimeError" in kod


def test_ornek_dizini_degisken_olarak_durur(kod):
    assert 'ORNEK_DIZIN = f"{KOK}/Hafta2/ornek_ses"' in kod
    assert 'os.environ["KT_ORNEK_DIZIN"] = ORNEK_DIZIN' in kod


def test_kurulum_ve_calistirma_adimlari(kod):
    assert 'drive.mount("/content/drive")' in kod
    assert '"reset", "--hard"' in kod                       # repo güncelleme
    assert 's.startswith(("torch==", "torchaudio=="))' in kod  # Colab'ın torch'u
    assert '"npm", "ci"' in kod and '"npm", "run", "build"' in kod and "shutil.which(\"npm\")" in kod
    assert '"app.py", "--web"' in kod
    assert "cloudflared" in kod and "trycloudflare" in kod and "font-size:34px" in kod


def test_yerel_makine_yolu_yok(defter):
    metin = json.dumps(defter, ensure_ascii=False)
    for yasak in ("C:\\\\Users", "C:/Users", "/home/", "/Users/"):
        assert yasak not in metin
