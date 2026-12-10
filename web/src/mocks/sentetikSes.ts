import type { Segment } from "@/api/sozlesme";
import { konusmaciIndeksi } from "@/lib/renkler";

const ORNEK_HIZI = 8000;
const SIN_BOYUTU = 4096;
const SIN_TABLOSU = (() => {
  const tablo = new Float32Array(SIN_BOYUTU);
  for (let i = 0; i < SIN_BOYUTU; i += 1) {
    tablo[i] = Math.sin((i / SIN_BOYUTU) * Math.PI * 2);
  }
  return tablo;
})();

function sinus(faz: number): number {
  // faz: 0..1 arası tur oranı
  const f = faz - Math.floor(faz);
  return SIN_TABLOSU[Math.floor(f * SIN_BOYUTU) % SIN_BOYUTU];
}

function yaziYaz(gorunum: DataView, ofset: number, metin: string): void {
  for (let i = 0; i < metin.length; i += 1) {
    gorunum.setUint8(ofset + i, metin.charCodeAt(i));
  }
}

/**
 * Sahte API için konuşmacıya göre ayrışan sentetik "konuşma" sesi üretir
 * (8 kHz, 8 bit mono WAV). Her konuşmacının temel frekansı farklıdır ve hece
 * ritmiyle titreşir; böylece sonuç ekranındaki oynatma, ses şiddeti ve
 * spektrum görselleştirmesi gerçek bir kayıtla aynı biçimde denenebilir.
 * 30 dakikalık kayıt ≈ 14,4 MB'tır.
 */
export function sentetikKonusmaWavUret(
  sureSn: number,
  segmentler: readonly Segment[]
): Uint8Array {
  const ornekSayisi = Math.max(1, Math.floor(sureSn * ORNEK_HIZI));
  const tampon = new ArrayBuffer(44 + ornekSayisi);
  const gorunum = new DataView(tampon);
  const veri = new Uint8Array(tampon, 44);
  veri.fill(128);

  yaziYaz(gorunum, 0, "RIFF");
  gorunum.setUint32(4, 36 + ornekSayisi, true);
  yaziYaz(gorunum, 8, "WAVE");
  yaziYaz(gorunum, 12, "fmt ");
  gorunum.setUint32(16, 16, true);
  gorunum.setUint16(20, 1, true);
  gorunum.setUint16(22, 1, true);
  gorunum.setUint32(24, ORNEK_HIZI, true);
  gorunum.setUint32(28, ORNEK_HIZI, true);
  gorunum.setUint16(32, 1, true);
  gorunum.setUint16(34, 8, true);
  yaziYaz(gorunum, 36, "data");
  gorunum.setUint32(40, ornekSayisi, true);

  for (const seg of segmentler) {
    const bas = Math.max(0, Math.floor(seg.bas * ORNEK_HIZI));
    const bit = Math.min(ornekSayisi, Math.floor(seg.bit * ORNEK_HIZI));
    const idx = konusmaciIndeksi(seg.kod);
    const temel = 118 + idx * 34;
    const hece = 2.8 + (idx % 4) * 0.45;
    let faz1 = 0;
    let faz2 = 0;
    let faz3 = 0;

    for (let i = bas; i < bit; i += 1) {
      const t = (i - bas) / ORNEK_HIZI;
      const sure = (bit - bas) / ORNEK_HIZI;
      const giris = Math.min(1, t / 0.04);
      const cikis = Math.min(1, (sure - t) / 0.06);
      const hecezarfi = 0.5 + 0.5 * Math.abs(sinus(t * hece * 0.5));
      const genlik = 0.52 * giris * cikis * hecezarfi;

      faz1 += temel / ORNEK_HIZI;
      faz2 += (temel * 2) / ORNEK_HIZI;
      faz3 += (temel * 3.02) / ORNEK_HIZI;
      const ornek = sinus(faz1) * 0.62 + sinus(faz2) * 0.26 + sinus(faz3) * 0.12;
      veri[i] = 128 + Math.round(ornek * genlik * 127);
    }
  }

  return new Uint8Array(tampon);
}

export const SENTETIK_ORNEK_HIZI = ORNEK_HIZI;
