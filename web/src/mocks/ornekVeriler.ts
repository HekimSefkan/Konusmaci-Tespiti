import type {
  DegerlendirmeMetrikleri,
  GommeNoktasi,
  KonusmaciBilgisi,
  KonusmaciDegisimi,
  Ornek,
  Segment,
  Sonuc,
} from "@/api/sozlesme";
import { konusmaciCekirdekRengiAl } from "@/lib/renkler";

/** data/sample/sldwj_000.0-090.0.rttm içeriği */
const RTTM_SLDWJ = `SPEAKER sldwj_000.0-090.0 1 0.080 6.760 <NA> <NA> spk01 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 8.240 22.400 <NA> <NA> spk00 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 31.960 2.920 <NA> <NA> spk02 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 35.000 5.960 <NA> <NA> spk00 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 41.160 5.720 <NA> <NA> spk02 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 46.880 9.200 <NA> <NA> spk00 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 56.120 4.000 <NA> <NA> spk02 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 60.120 6.760 <NA> <NA> spk00 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 67.200 1.560 <NA> <NA> spk02 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 68.800 5.480 <NA> <NA> spk02 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 74.320 8.280 <NA> <NA> spk00 <NA> <NA>
SPEAKER sldwj_000.0-090.0 1 82.680 7.320 <NA> <NA> spk02 <NA> <NA>`;

/** data/sample/luvfz_113.0-203.0.rttm içeriği */
const RTTM_LUVFZ = `SPEAKER luvfz_113.0-203.0 1 0.000 4.600 <NA> <NA> spk03 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 4.760 2.240 <NA> <NA> spk04 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 8.160 1.000 <NA> <NA> spk05 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 9.640 0.640 <NA> <NA> spk03 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 11.680 4.360 <NA> <NA> spk05 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 15.880 6.720 <NA> <NA> spk06 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 19.120 0.720 <NA> <NA> spk02 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 22.880 12.080 <NA> <NA> spk00 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 34.960 11.280 <NA> <NA> spk01 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 45.720 0.480 <NA> <NA> spk05 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 45.960 10.200 <NA> <NA> spk02 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 56.160 8.560 <NA> <NA> spk03 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 67.680 5.400 <NA> <NA> spk00 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 73.520 2.320 <NA> <NA> spk03 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 75.680 1.320 <NA> <NA> spk00 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 76.760 1.000 <NA> <NA> spk03 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 77.520 1.000 <NA> <NA> spk00 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 79.480 1.800 <NA> <NA> spk01 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 81.320 1.960 <NA> <NA> spk05 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 83.280 1.080 <NA> <NA> spk01 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 84.400 1.120 <NA> <NA> spk02 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 85.560 0.720 <NA> <NA> spk06 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 86.040 1.160 <NA> <NA> spk02 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 86.840 1.280 <NA> <NA> spk06 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 87.680 1.360 <NA> <NA> spk02 <NA> <NA>
SPEAKER luvfz_113.0-203.0 1 89.040 0.800 <NA> <NA> spk06 <NA> <NA>`;

/** data/sample/abjxc_tam.rttm içeriği */
const RTTM_ABJXC = `SPEAKER abjxc_tam 1 0.400 6.640 <NA> <NA> spk00 <NA> <NA>
SPEAKER abjxc_tam 1 8.680 55.960 <NA> <NA> spk00 <NA> <NA>`;

function rttmCoz(rttm: string): Segment[] {
  return rttm
    .split(/\r?\n/)
    .map((satir) => satir.trim())
    .filter((satir) => satir.startsWith("SPEAKER"))
    .map((satir) => {
      const parcalar = satir.split(/\s+/);
      const bas = Number(parcalar[3]);
      const sure = Number(parcalar[4]);
      const kod = parcalar[7] || "spk00";
      return {
        bas: Number(bas.toFixed(3)),
        bit: Number((bas + sure).toFixed(3)),
        kod,
      };
    })
    .sort((a, b) => a.bas - b.bas);
}

function vadBolgeleriBirlestir(segmentler: Segment[]): Array<[number, number]> {
  if (segmentler.length === 0) return [];
  const sirali = [...segmentler].sort((a, b) => a.bas - b.bas);
  const sonuc: Array<[number, number]> = [[sirali[0].bas, sirali[0].bit]];
  for (let i = 1; i < sirali.length; i += 1) {
    const onceki = sonuc[sonuc.length - 1];
    const simdiki = sirali[i];
    if (simdiki.bas <= onceki[1] + 0.35) {
      onceki[1] = Math.max(onceki[1], simdiki.bit);
    } else {
      sonuc.push([simdiki.bas, simdiki.bit]);
    }
  }
  return sonuc;
}

function degisimleriHesapla(segmentler: Segment[]): KonusmaciDegisimi[] {
  const degisimler: KonusmaciDegisimi[] = [];
  for (let i = 1; i < segmentler.length; i += 1) {
    const onceki = segmentler[i - 1];
    const simdiki = segmentler[i];
    if (onceki.kod !== simdiki.kod) {
      degisimler.push({
        zaman: Number(simdiki.bas.toFixed(3)),
        onceki: onceki.kod,
        sonraki: simdiki.kod,
      });
    }
  }
  return degisimler;
}

function konusmacilariHesapla(
  segmentler: Segment[],
  adEslemesi: Record<string, string> = {}
): KonusmaciBilgisi[] {
  const harita = new Map<
    string,
    { toplam: number; enUzun: [number, number]; enUzunSure: number }
  >();

  let genelToplam = 0;
  for (const seg of segmentler) {
    const sure = Math.max(0, seg.bit - seg.bas);
    genelToplam += sure;
    const kayit = harita.get(seg.kod) ?? {
      toplam: 0,
      enUzun: [seg.bas, seg.bit],
      enUzunSure: 0,
    };
    kayit.toplam += sure;
    if (sure > kayit.enUzunSure) {
      kayit.enUzunSure = sure;
      kayit.enUzun = [seg.bas, seg.bit];
    }
    harita.set(seg.kod, kayit);
  }

  return Array.from(harita.entries())
    .sort((a, b) => b[1].toplam - a[1].toplam)
    .map(([kod, veri]) => {
      const no = parseInt(kod.replace(/\D+/g, ""), 10);
      const varsayilanAd = Number.isFinite(no)
        ? `Konuşmacı ${no + 1}`
        : kod;
      return {
        kod,
        ad: adEslemesi[kod] ?? varsayilanAd,
        renk: konusmaciCekirdekRengiAl(kod),
        toplam_sn: Number(veri.toplam.toFixed(2)),
        pay: genelToplam > 0 ? Number((veri.toplam / genelToplam).toFixed(4)) : 0,
        en_uzun: veri.enUzun,
      };
    });
}

function segmentlerdenDalgaUret(
  segmentler: Segment[],
  sureSn: number,
  noktaSayisi = 2000
): Array<[number, number]> {
  const noktalar: Array<[number, number]> = [];
  const adim = sureSn / noktaSayisi;
  let segIdx = 0;

  for (let i = 0; i < noktaSayisi; i += 1) {
    const t = i * adim;
    while (segIdx < segmentler.length && segmentler[segIdx].bit < t) {
      segIdx += 1;
    }
    const aktif =
      segIdx < segmentler.length &&
      t >= segmentler[segIdx].bas &&
      t <= segmentler[segIdx].bit;

    const modulasyon =
      Math.abs(Math.sin(i * 0.19) * Math.cos(i * 0.047)) * 0.65 +
      Math.abs(Math.sin(i * 0.61)) * 0.25;
    const tepe = aktif ? Math.min(0.96, 0.22 + modulasyon) : 0.025 + (i % 5) * 0.008;
    const taban = -tepe * (0.86 + ((i * 7) % 14) / 100);

    noktalar.push([Number(taban.toFixed(4)), Number(tepe.toFixed(4))]);
  }

  return noktalar;
}

function benzerlikMatrisiUret(kodlar: string[]): number[][] {
  return kodlar.map((a, i) =>
    kodlar.map((b, j) => {
      if (i === j) return 1;
      const fark = Math.abs(i - j);
      const temel = 0.18 + ((a.charCodeAt(a.length - 1) + b.charCodeAt(b.length - 1)) % 17) / 100;
      return Number(Math.min(0.49, temel / (1 + fark * 0.15)).toFixed(3));
    })
  );
}

function gommeHaritasiUret(segmentler: Segment[], kodlar: string[]): GommeNoktasi[] {
  const noktalar: GommeNoktasi[] = [];
  const merkezler = new Map<string, [number, number]>();
  kodlar.forEach((kod, idx) => {
    const aci = (idx / Math.max(1, kodlar.length)) * Math.PI * 2;
    merkezler.set(kod, [Math.cos(aci) * 3.2, Math.sin(aci) * 3.2]);
  });

  const adim = Math.max(1, Math.floor(segmentler.length / 80));
  for (let i = 0; i < segmentler.length; i += adim) {
    const seg = segmentler[i];
    const [mx, my] = merkezler.get(seg.kod) ?? [0, 0];
    const sapmaX = Math.sin(i * 1.73 + seg.bas) * 0.55;
    const sapmaY = Math.cos(i * 2.11 + seg.bit) * 0.55;
    noktalar.push({
      x: Number((mx + sapmaX).toFixed(3)),
      y: Number((my + sapmaY).toFixed(3)),
      kod: seg.kod,
      bas: seg.bas,
      bit: seg.bit,
    });
  }
  return noktalar;
}

function rttmMetniUret(dosyaKoku: string, segmentler: Segment[]): string {
  return segmentler
    .map(
      (s) =>
        `SPEAKER ${dosyaKoku} 1 ${s.bas.toFixed(3)} ${(s.bit - s.bas).toFixed(
          3
        )} <NA> <NA> ${s.kod} <NA> <NA>`
    )
    .join("\n");
}

/** src/arayuz.py::_sure_yaz ile aynı biçim: 59,4 sn / 12 dk 05 sn */
function sureYaz(sn: number): string {
  if (sn < 60) return `${sn.toFixed(1).replace(".", ",")} sn`;
  const toplam = Math.round(sn);
  const dk = Math.floor(toplam / 60);
  const kalan = toplam % 60;
  return `${dk} dk ${String(kalan).padStart(2, "0")} sn`;
}

/** src/arayuz.py::ozet_cumlesi ile aynı Türkçe cümle kalıbı (gerçek API'nin özeti) */
function ozetCumlesiUret(
  konusmacilar: KonusmaciBilgisi[],
  degisimSayisi: number
): string {
  if (konusmacilar.length === 0) return "Kayıtta konuşma bulunamadı.";
  const ilk = konusmacilar[0];
  if (konusmacilar.length === 1) {
    return `Kayıtta tek kişi konuşuyor (${ilk.ad}, ${sureYaz(
      ilk.toplam_sn
    )}); konuşmacı değişimi yok.`;
  }
  const yuzde = `%${(ilk.pay * 100).toFixed(1).replace(".", ",")}`;
  return (
    `Kayıtta ${konusmacilar.length} kişi konuşuyor. En çok ${ilk.ad} konuşuyor ` +
    `(${yuzde} pay, ${sureYaz(ilk.toplam_sn)}). Konuşmacı ${degisimSayisi} kez değişiyor.`
  );
}

function rttmSonucOlustur(ayar: {
  id: string;
  dosya_adi: string;
  sure_sn: number;
  islem_sn: number;
  rttm: string;
  metrikler: DegerlendirmeMetrikleri | null;
  adEslemesi?: Record<string, string>;
}): Sonuc {
  const segmentler = rttmCoz(ayar.rttm);
  const konusmacilar = konusmacilariHesapla(segmentler, ayar.adEslemesi);
  const degisimler = degisimleriHesapla(segmentler);
  const kodlar = konusmacilar.map((k) => k.kod);
  const vadBolgeleri = vadBolgeleriBirlestir(segmentler);
  const okuma = Number((ayar.islem_sn * 0.08).toFixed(2));
  const vad = Number((ayar.islem_sn * 0.22).toFixed(2));
  const oznitelik = Number((ayar.islem_sn * 0.54).toFixed(2));
  const kumeleme = Number((ayar.islem_sn - okuma - vad - oznitelik).toFixed(2));

  return {
    id: ayar.id,
    dosya_adi: ayar.dosya_adi,
    sure_sn: ayar.sure_sn,
    islem_sn: ayar.islem_sn,
    ozet: {
      cumle: ozetCumlesiUret(konusmacilar, degisimler.length),
      konusmaci_sayisi: konusmacilar.length,
      degisim_sayisi: degisimler.length,
    },
    konusmacilar,
    segmentler,
    degisimler,
    dalga: {
      noktalar: segmentlerdenDalgaUret(segmentler, ayar.sure_sn, 2000),
      adim_sn: ayar.sure_sn / 2000,
    },
    teknik: {
      yontem: "ecapa",
      esik: 0.62,
      cihaz: "cpu",
      asama_sureleri: { okuma, vad, oznitelik, kumeleme },
      vad_bolgeleri: vadBolgeleri,
      benzerlik: {
        kodlar,
        matris: benzerlikMatrisiUret(kodlar),
      },
      gomme_haritasi: gommeHaritasiUret(segmentler, kodlar),
      metrikler: ayar.metrikler,
      referans: ayar.metrikler ? segmentler : null,
      rttm: ayar.rttm,
    },
  };
}

/**
 * 30 dakika (1800 sn), 8 konuşmacı ve tam 400 konuşmacı değişimli büyük sentetik sonuç.
 */
function otuzDakikalikSonucUret(): Sonuc {
  const sureSn = 1800;
  const konusmaciSayisi = 8;
  const hedefDegisim = 400;
  const segmentSayisi = hedefDegisim + 1;
  const ortalamaAdim = sureSn / segmentSayisi;
  const segmentler: Segment[] = [];

  let zaman = 0;
  let oncekiKod = "spk00";
  for (let i = 0; i < segmentSayisi; i += 1) {
    const indeks = i === 0 ? 0 : (i * 3 + (i % 5) + 1) % konusmaciSayisi;
    let kod = `spk0${indeks}`;
    if (i > 0 && kod === oncekiKod) {
      kod = `spk0${(indeks + 1) % konusmaciSayisi}`;
    }
    oncekiKod = kod;
    const bosluk = i === 0 ? 0.35 : 0.12 + ((i * 13) % 7) * 0.05;
    const bas = Number(Math.min(sureSn - 0.5, zaman + bosluk).toFixed(3));
    const bit =
      i === segmentSayisi - 1
        ? sureSn
        : Number(Math.min(sureSn, (i + 1) * ortalamaAdim).toFixed(3));
    if (bit > bas) {
      segmentler.push({ bas, bit, kod });
    }
    zaman = bit;
  }

  const dosyaKoku = "panel_toplanti_30dk";
  const rttm = rttmMetniUret(dosyaKoku, segmentler);
  return rttmSonucOlustur({
    id: "ornek-30dk-panel",
    dosya_adi: "panel_toplanti_30dk.wav",
    sure_sn: sureSn,
    islem_sn: 18.4,
    rttm,
    metrikler: null,
  });
}

export interface OrnekTanimi extends Ornek {
  /** Önceden hesaplanmış sahte sonuç (analiz sonuç kimliği `sonuc.id`) */
  sonuc: Sonuc;
}

export const ORNEK_SLDWJ = rttmSonucOlustur({
  id: "ornek-sldwj",
  dosya_adi: "sldwj_000.0-090.0.wav",
  sure_sn: 90,
  islem_sn: 2.1,
  rttm: RTTM_SLDWJ,
  metrikler: {
    der: 0.048,
    jer: 0.092,
    f1: 0.81,
    kacirilan: 0.011,
    yanlis_alarm: 0.008,
    karisiklik: 0.029,
  },
  adEslemesi: {
    spk00: "Sunucu",
    spk01: "Konuk 1",
    spk02: "Konuk 2",
  },
});

export const ORNEK_LUVFZ = rttmSonucOlustur({
  id: "ornek-luvfz",
  dosya_adi: "luvfz_113.0-203.0.wav",
  sure_sn: 90,
  islem_sn: 2.8,
  rttm: RTTM_LUVFZ,
  metrikler: {
    der: 0.114,
    jer: 0.215,
    f1: 0.62,
    kacirilan: 0.023,
    yanlis_alarm: 0.014,
    karisiklik: 0.077,
  },
});

export const ORNEK_ABJXC = rttmSonucOlustur({
  id: "ornek-abjxc",
  dosya_adi: "abjxc_tam.wav",
  sure_sn: 65,
  islem_sn: 1.4,
  rttm: RTTM_ABJXC,
  metrikler: {
    der: 0.012,
    jer: 0.018,
    f1: 1.0,
    kacirilan: 0.006,
    yanlis_alarm: 0.006,
    karisiklik: 0.0,
  },
  adEslemesi: {
    spk00: "Tek Konuşmacı",
  },
});

export const ORNEK_PANEL_30DK = otuzDakikalikSonucUret();

/**
 * GET /api/ornekler yanıtının kaynağı. `kimlik` uzantısız dosya adıdır
 * ([A-Za-z0-9_.-]+); `ad` sunucudaki dosya adıdır. `referansli`, data/sample
 * altında aynı adla RTTM bulunduğunu gösterir (metrikler dolar).
 */
export const ORNEK_TANIMLARI: readonly OrnekTanimi[] = [
  {
    kimlik: "sldwj_000.0-090.0",
    ad: ORNEK_SLDWJ.dosya_adi,
    sure_sn: ORNEK_SLDWJ.sure_sn,
    referansli: true,
    sonuc: ORNEK_SLDWJ,
  },
  {
    kimlik: "luvfz_113.0-203.0",
    ad: ORNEK_LUVFZ.dosya_adi,
    sure_sn: ORNEK_LUVFZ.sure_sn,
    referansli: true,
    sonuc: ORNEK_LUVFZ,
  },
  {
    kimlik: "abjxc_tam",
    ad: ORNEK_ABJXC.dosya_adi,
    sure_sn: ORNEK_ABJXC.sure_sn,
    referansli: true,
    sonuc: ORNEK_ABJXC,
  },
  {
    kimlik: "panel_toplanti_30dk",
    ad: ORNEK_PANEL_30DK.dosya_adi,
    sure_sn: ORNEK_PANEL_30DK.sure_sn,
    referansli: false,
    sonuc: ORNEK_PANEL_30DK,
  },
] as const;

export const ORNEK_LISTESI: readonly Ornek[] = ORNEK_TANIMLARI.map(
  ({ kimlik, ad, sure_sn, referansli }) => ({ kimlik, ad, sure_sn, referansli })
);

export const ORNEK_KIMLIK_DESENI = /^[A-Za-z0-9_.-]+$/;

export function ornekTanimiBul(kimlik: string): OrnekTanimi | null {
  return ORNEK_TANIMLARI.find((o) => o.kimlik === kimlik) ?? null;
}

export function dosyaAdindanOrnekSonucSec(dosyaAdi: string): Sonuc {
  const kucuk = dosyaAdi.toLowerCase();
  if (kucuk.includes("luvfz")) return structuredClone(ORNEK_LUVFZ);
  if (kucuk.includes("abjxc")) return structuredClone(ORNEK_ABJXC);
  if (kucuk.includes("30dk") || kucuk.includes("panel")) {
    return structuredClone(ORNEK_PANEL_30DK);
  }
  const baz = structuredClone(ORNEK_SLDWJ);
  baz.dosya_adi = dosyaAdi || baz.dosya_adi;
  return baz;
}
