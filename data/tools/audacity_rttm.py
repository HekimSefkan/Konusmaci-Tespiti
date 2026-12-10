#!/usr/bin/env python3
"""Audacity etiket dışa aktarımını RTTM biçimine dönüştürür."""

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from src.cikti import rttm_yaz  # noqa: E402


def etiketleri_oku(yol):
    """Sekmeyle ayrılmış Audacity etiketlerini segment listesi olarak okur."""
    segmentler = []
    with open(yol, encoding="utf-8-sig") as dosya:
        for satir_no, satir in enumerate(dosya, 1):
            if not satir.strip():
                continue
            alanlar = satir.rstrip("\r\n").split("\t")
            if len(alanlar) != 3:
                raise ValueError(f"{satir_no}. satır geçersiz: üç sekmeyle ayrılmış alan bekleniyor")

            try:
                baslangic, bitis = map(float, alanlar[:2])
            except ValueError as exc:
                raise ValueError(f"{satir_no}. satır geçersiz: başlangıç ve bitiş saniye olmalı") from exc

            etiket = alanlar[2].strip()
            if not math.isfinite(baslangic) or not math.isfinite(bitis):
                raise ValueError(f"{satir_no}. satır geçersiz: başlangıç ve bitiş sonlu olmalı")
            if baslangic < 0 or bitis <= baslangic:
                raise ValueError(f"{satir_no}. satır geçersiz: bitiş başlangıçtan büyük olmalı")
            if not etiket:
                raise ValueError(f"{satir_no}. satır geçersiz: etiket boş olamaz")
            segmentler.append((baslangic, bitis, etiket))
    return segmentler


def main():
    parser = argparse.ArgumentParser(
        description="Audacity etiketlerini RTTM biçimine dönüştürür."
    )
    parser.add_argument("girdi", help="Audacity'nin sekmeyle ayrılmış etiket dosyası")
    parser.add_argument("-o", required=True, help="Oluşturulacak RTTM dosyası")
    parser.add_argument("--dosya-id", required=True, help="RTTM içindeki kayıt kimliği")
    args = parser.parse_args()

    try:
        segmentler = etiketleri_oku(args.girdi)
    except ValueError as exc:
        parser.error(str(exc))
    rttm_yaz(segmentler, args.dosya_id, args.o)


if __name__ == "__main__":
    main()
