export interface KonusmaciRenk {
  kod: string;
  ad: string;
  /** Ortak çekirdek / çizelge rengi */
  cekirdek: string;
  /** Koyu zeminde yüksek karşıtlıklı vurgu */
  koyu: string;
  /** Açık zeminde yüksek karşıtlıklı vurgu */
  acik: string;
}

/**
 * 10 canlı, renk körlüğüne uygun (Okabe-Ito & Paul Tol esinli) konuşmacı rengi.
 * Aynı konuşmacı kodu her ekranda ve her temada aynı kimlik rengini taşır.
 */
export const KONUSMACI_PALETI: readonly KonusmaciRenk[] = [
  { kod: "spk00", ad: "Kobalt Mavi", cekirdek: "#3B82F6", koyu: "#60A5FA", acik: "#1D4ED8" },
  { kod: "spk01", ad: "Kehribar Turuncu", cekirdek: "#EA6D1A", koyu: "#FB923C", acik: "#B45309" },
  { kod: "spk02", ad: "Zümrüt Turkuaz", cekirdek: "#14B8A6", koyu: "#2DD4BF", acik: "#0F766E" },
  { kod: "spk03", ad: "Mercan Gül", cekirdek: "#E11D48", koyu: "#FB7185", acik: "#BE123C" },
  { kod: "spk04", ad: "Eflatun Orkide", cekirdek: "#9333EA", koyu: "#C084FC", acik: "#7E22CE" },
  { kod: "spk05", ad: "Gökyüzü Camgöbeği", cekirdek: "#0EA5E9", koyu: "#38BDF8", acik: "#0369A1" },
  { kod: "spk06", ad: "Altın Hardal", cekirdek: "#D99B06", koyu: "#FACC15", acik: "#92400E" },
  { kod: "spk07", ad: "Adaçayı Yeşili", cekirdek: "#65A30D", koyu: "#A3E635", acik: "#3F6212" },
  { kod: "spk08", ad: "Fuşya Şarap", cekirdek: "#DB2777", koyu: "#F472B6", acik: "#9D174D" },
  { kod: "spk09", ad: "Çivit İndigo", cekirdek: "#6366F1", koyu: "#818CF8", acik: "#4338CA" },
] as const;

export function konusmaciIndeksi(kod: string): number {
  const eslesme = kod.match(/(\d+)$/);
  if (eslesme) {
    return Math.abs(parseInt(eslesme[1], 10)) % KONUSMACI_PALETI.length;
  }
  let toplam = 0;
  for (let i = 0; i < kod.length; i += 1) {
    toplam = (toplam * 31 + kod.charCodeAt(i)) >>> 0;
  }
  return toplam % KONUSMACI_PALETI.length;
}

export function konusmaciRengiAl(kod: string, tema: "dark" | "light" = "dark"): string {
  const palet = KONUSMACI_PALETI[konusmaciIndeksi(kod)];
  return tema === "dark" ? palet.koyu : palet.acik;
}

export function konusmaciCekirdekRengiAl(kod: string): string {
  return KONUSMACI_PALETI[konusmaciIndeksi(kod)].cekirdek;
}
