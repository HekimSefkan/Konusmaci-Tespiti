import type { DalgaVerisi } from "@/api/sozlesme";

export interface IstemciDalgaSonucu {
  dalga: DalgaVerisi;
  sureSn: number;
  kaynak: "audio-context" | "yedek";
}

const HEDEF_NOKTA_SAYISI = 2000;

/**
 * Verilen ses kanal verisinden ~2000 [min, max] örneği çıkarır.
 */
export function kanaldanDalgaUret(
  ornekler: Float32Array,
  ornekHizi: number,
  hedefNokta = HEDEF_NOKTA_SAYISI
): DalgaVerisi {
  const sureSn = ornekHizi > 0 ? ornekler.length / ornekHizi : 0;
  const noktaSayisi = Math.max(120, Math.min(hedefNokta, ornekler.length || hedefNokta));
  const adimOrnek = Math.max(1, Math.floor(ornekler.length / noktaSayisi));
  const noktalar: Array<[number, number]> = [];

  for (let i = 0; i < noktaSayisi; i += 1) {
    const bas = i * adimOrnek;
    const bit = Math.min(ornekler.length, bas + adimOrnek);
    if (bas >= bit) {
      noktalar.push([0, 0]);
      continue;
    }
    let min = 1;
    let maks = -1;
    for (let j = bas; j < bit; j += 1) {
      const v = ornekler[j];
      if (v < min) min = v;
      if (v > maks) maks = v;
    }
    noktalar.push([
      Number(Math.max(-1, min).toFixed(4)),
      Number(Math.min(1, maks).toFixed(4)),
    ]);
  }

  return {
    noktalar,
    adim_sn: sureSn > 0 ? sureSn / noktalar.length : 0.045,
  };
}

/**
 * Dosya ikilisini AudioContext ile çözmeden deterministik önizleme dalgası üretir
 * (örneğin tarayıcı çözücüsü desteklemediğinde veya sentetik test dosyalarında).
 */
export function yedekDalgaUret(
  dosyaAdi: string,
  baytUzunlugu: number,
  varsayilanSureSn = 45
): IstemciDalgaSonucu {
  const tohumBas = Array.from(dosyaAdi).reduce(
    (acc, ch) => (acc * 33 + ch.charCodeAt(0)) >>> 0,
    5381
  );
  const sureSn = Math.max(
    8,
    Math.min(1800, baytUzunlugu > 4096 ? Math.round(baytUzunlugu / 32000) : varsayilanSureSn)
  );
  const noktaSayisi = HEDEF_NOKTA_SAYISI;
  const noktalar: Array<[number, number]> = [];
  let durum = (tohumBas ^ baytUzunlugu) >>> 0 || 1337;

  for (let i = 0; i < noktaSayisi; i += 1) {
    durum = (durum * 1664525 + 1013904223) >>> 0;
    const r1 = (durum & 0xffff) / 0xffff;
    const faz = (i / noktaSayisi) * Math.PI * 18;
    const zarf = Math.max(0.06, Math.abs(Math.sin(faz)) * 0.68 + 0.14);
    const genlik = Math.min(0.96, zarf * (0.35 + r1 * 0.65));
    noktalar.push([
      Number((-genlik * (0.85 + (r1 % 0.15))).toFixed(4)),
      Number(genlik.toFixed(4)),
    ]);
  }

  return {
    dalga: {
      noktalar,
      adim_sn: sureSn / noktaSayisi,
    },
    sureSn,
    kaynak: "yedek",
  };
}

/**
 * Ses dosyasını doğrudan tarayıcıda çözüp dalga noktalarını ve süreyi çıkarır.
 * Sunucuyu beklemeden anlık görselleştirme sağlar.
 */
export async function dosyadanDalgaCikar(
  dosya: File
): Promise<IstemciDalgaSonucu> {
  const AudioCtx =
    typeof window !== "undefined"
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      : undefined;

  if (!AudioCtx) {
    return yedekDalgaUret(dosya.name, dosya.size);
  }

  let ctx: AudioContext | null = null;
  try {
    const tampon = await dosya.arrayBuffer();
    ctx = new AudioCtx();
    const sesTampon = await ctx.decodeAudioData(tampon.slice(0));
    const kanal = sesTampon.getChannelData(0);
    const dalga = kanaldanDalgaUret(kanal, sesTampon.sampleRate);
    return {
      dalga,
      sureSn: sesTampon.duration,
      kaynak: "audio-context",
    };
  } catch {
    return yedekDalgaUret(dosya.name, dosya.size);
  } finally {
    if (ctx && typeof ctx.close === "function") {
      void ctx.close().catch(() => {});
    }
  }
}

/**
 * Tarayıcıda çalınabilir veya örnek olarak gönderilebilir hafif PCM WAV üretir.
 */
export function sentetikWavOlustur(
  sureSn = 4,
  ornekHizi = 8000,
  frekansHz = 220
): Uint8Array {
  const ornekSayisi = Math.max(1, Math.floor(sureSn * ornekHizi));
  const veriBayt = ornekSayisi * 2;
  const tampon = new ArrayBuffer(44 + veriBayt);
  const gorunum = new DataView(tampon);

  const yaziYaz = (ofset: number, metin: string) => {
    for (let i = 0; i < metin.length; i += 1) {
      gorunum.setUint8(ofset + i, metin.charCodeAt(i));
    }
  };

  yaziYaz(0, "RIFF");
  gorunum.setUint32(4, 36 + veriBayt, true);
  yaziYaz(8, "WAVE");
  yaziYaz(12, "fmt ");
  gorunum.setUint32(16, 16, true);
  gorunum.setUint16(20, 1, true); // PCM
  gorunum.setUint16(22, 1, true); // Mono
  gorunum.setUint32(24, ornekHizi, true);
  gorunum.setUint32(28, ornekHizi * 2, true);
  gorunum.setUint16(32, 2, true);
  gorunum.setUint16(34, 16, true);
  yaziYaz(36, "data");
  gorunum.setUint32(40, veriBayt, true);

  for (let i = 0; i < ornekSayisi; i += 1) {
    const t = i / ornekHizi;
    const zarf = 0.25 + 0.25 * Math.sin(t * 2.5);
    const deger = Math.sin(2 * Math.PI * frekansHz * t) * zarf;
    gorunum.setInt16(44 + i * 2, Math.round(deger * 32767), true);
  }

  return new Uint8Array(tampon);
}
