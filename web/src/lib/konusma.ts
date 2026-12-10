import type { KonusmaciBilgisi, KonusmaciDegisimi, Segment } from "@/api/sozlesme";

/**
 * Sonuç ekranının saf (arayüzden bağımsız) yardımcıları.
 * Tümü tarayıcı API'si olmadan test edilebilir.
 */

/** `bas`'a göre sıralı segmentlerde t anında konuşan segmentin sırası; yoksa -1. */
export function aktifSegmentIndeksi(
  segmentler: readonly Segment[],
  t: number
): number {
  let alt = 0;
  let ust = segmentler.length - 1;
  let aday = -1;
  // t'den önce (veya t'de) başlayan son segmenti bul
  while (alt <= ust) {
    const orta = (alt + ust) >> 1;
    if (segmentler[orta].bas <= t) {
      aday = orta;
      alt = orta + 1;
    } else {
      ust = orta - 1;
    }
  }
  if (aday < 0) return -1;
  // Üst üste binen segmentlerde geriye doğru kısa bir tarama yap
  for (let i = aday; i >= 0 && i > aday - 4; i -= 1) {
    if (t < segmentler[i].bit) return i;
  }
  return -1;
}

export function segmentleriSirala(segmentler: readonly Segment[]): Segment[] {
  return [...segmentler].sort((a, b) => a.bas - b.bas || a.bit - b.bit);
}

/** 134 sn → "02:14"; bir saati aşarsa "1:02:14" */
export function zamanEtiketi(saniye: number): string {
  if (!Number.isFinite(saniye) || saniye < 0) return "00:00";
  const toplam = Math.floor(saniye);
  const saat = Math.floor(toplam / 3600);
  const dk = Math.floor((toplam % 3600) / 60);
  const sn = toplam % 60;
  const ikili = (n: number) => String(n).padStart(2, "0");
  return saat > 0 ? `${saat}:${ikili(dk)}:${ikili(sn)}` : `${ikili(dk)}:${ikili(sn)}`;
}

/** 72,4 → "1 dk 12 sn"; 8,3 → "8,3 sn" (arayüzdeki özet cümlesiyle aynı biçim) */
export function sureYazisi(saniye: number): string {
  if (!Number.isFinite(saniye) || saniye < 0) return "0,0 sn";
  if (saniye < 60) return `${saniye.toFixed(1).replace(".", ",")} sn`;
  const toplam = Math.round(saniye);
  const dk = Math.floor(toplam / 60);
  const sn = toplam % 60;
  return `${dk} dk ${String(sn).padStart(2, "0")} sn`;
}

export interface MetinParcasi {
  tip: "metin" | "sayi";
  ham: string;
  /** yalnızca sayı parçalarında */
  deger?: number;
  ondalik?: number;
  /** baştaki sıfırları korumak için asgari hane sayısı ("05" → 2) */
  minHane?: number;
}

const SAYI_DESENI = /\d+(?:,\d+)?/g;

/**
 * "Kayıtta 3 kişi konuşuyor (%62,5 pay, 1 dk 05 sn)" gibi bir cümleyi metin ve sayı
 * parçalarına böler; sayılar arayüzde sayarak gelebilir.
 */
export function sayilariAyir(metin: string): MetinParcasi[] {
  const parcalar: MetinParcasi[] = [];
  let son = 0;
  for (const eslesme of metin.matchAll(SAYI_DESENI)) {
    const bas = eslesme.index ?? 0;
    if (bas > son) {
      parcalar.push({ tip: "metin", ham: metin.slice(son, bas) });
    }
    const ham = eslesme[0];
    const [tam, kesir] = ham.split(",");
    parcalar.push({
      tip: "sayi",
      ham,
      deger: Number(ham.replace(",", ".")),
      ondalik: kesir ? kesir.length : 0,
      minHane: tam.length > 1 && tam.startsWith("0") ? tam.length : undefined,
    });
    son = bas + ham.length;
  }
  if (son < metin.length) {
    parcalar.push({ tip: "metin", ham: metin.slice(son) });
  }
  return parcalar;
}

/**
 * Değişim iğnelerini, ekranda en az `enAzPiksel` aralıkla kalacak biçimde seyrelt:
 * dönen dizi her iğne için görünür olup olmadığını söyler. İlk iğne her zaman görünür.
 */
export function igneGorunurlugu(
  zamanlar: readonly number[],
  saniyeBasinaPiksel: number,
  enAzPiksel = 14
): boolean[] {
  const esik = saniyeBasinaPiksel > 0 ? enAzPiksel / saniyeBasinaPiksel : Infinity;
  const gorunur: boolean[] = [];
  let sonGorunen = -Infinity;
  for (const zaman of zamanlar) {
    if (zaman - sonGorunen >= esik) {
      gorunur.push(true);
      sonGorunen = zaman;
    } else {
      gorunur.push(false);
    }
  }
  return gorunur;
}

export interface SanalAralik {
  /** çizilecek ilk satır (dahil) */
  bas: number;
  /** çizilecek son satır (hariç) */
  bit: number;
}

/** Sabit satır yüksekliğiyle sanal listenin görünür aralığı (+ tampon satırlar). */
export function sanalAralik(
  kaydirma: number,
  gorunumYuksekligi: number,
  satirYuksekligi: number,
  toplam: number,
  tampon = 6
): SanalAralik {
  if (toplam <= 0 || satirYuksekligi <= 0) return { bas: 0, bit: 0 };
  const ilk = Math.floor(Math.max(0, kaydirma) / satirYuksekligi);
  const son = Math.ceil((Math.max(0, kaydirma) + gorunumYuksekligi) / satirYuksekligi);
  return {
    bas: Math.max(0, ilk - tampon),
    bit: Math.min(toplam, son + tampon),
  };
}

/** Bir satırı görünüm ortasına getiren kaydırma konumu (sınırlar içinde). */
export function ortalamaKaydirmasi(
  satir: number,
  gorunumYuksekligi: number,
  satirYuksekligi: number,
  toplam: number
): number {
  const hedef = satir * satirYuksekligi - (gorunumYuksekligi - satirYuksekligi) / 2;
  const enBuyuk = Math.max(0, toplam * satirYuksekligi - gorunumYuksekligi);
  return Math.min(enBuyuk, Math.max(0, hedef));
}

/** İki konuşmacı arası değişimin okunur açıklaması */
export function degisimAciklamasi(
  degisim: KonusmaciDegisimi,
  adBul: (kod: string) => string
): string {
  return `${zamanEtiketi(degisim.zaman)} — ${adBul(degisim.onceki)} → ${adBul(degisim.sonraki)}`;
}

/** Konuşma payına göre küre çapı (px): küçük pay küçük, büyük pay büyük küre. */
export function kureCapi(pay: number, enKucuk: number, enBuyuk: number): number {
  const p = Math.min(1, Math.max(0, pay));
  return Math.round(enKucuk + (enBuyuk - enKucuk) * Math.sqrt(p));
}

/** Konuşmacı kodundan görünen ad (özel ad > API adı > kod) */
export function adHaritasi(
  konusmacilar: readonly KonusmaciBilgisi[]
): (kod: string) => string {
  const harita = new Map(konusmacilar.map((k) => [k.kod, k.ad]));
  return (kod) => harita.get(kod) ?? kod;
}
