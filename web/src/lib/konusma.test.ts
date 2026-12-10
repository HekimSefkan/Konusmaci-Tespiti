import { describe, expect, it } from "vitest";
import type { Segment } from "@/api/sozlesme";
import {
  adHaritasi,
  aktifSegmentIndeksi,
  degisimAciklamasi,
  igneGorunurlugu,
  kureCapi,
  ortalamaKaydirmasi,
  sanalAralik,
  sayilariAyir,
  segmentleriSirala,
  sureYazisi,
  zamanEtiketi,
} from "./konusma";

const SEGMENTLER: Segment[] = [
  { bas: 0, bit: 5, kod: "K1" },
  { bas: 8, bit: 12, kod: "K2" },
  { bas: 12, bit: 20, kod: "K1" },
];

describe("aktifSegmentIndeksi", () => {
  it("konuşma içindeki anı doğru balona eşler", () => {
    expect(aktifSegmentIndeksi(SEGMENTLER, 0)).toBe(0);
    expect(aktifSegmentIndeksi(SEGMENTLER, 4.9)).toBe(0);
    expect(aktifSegmentIndeksi(SEGMENTLER, 9)).toBe(1);
    expect(aktifSegmentIndeksi(SEGMENTLER, 12)).toBe(2);
  });

  it("sessizlikte ve kayıt dışında -1 döner", () => {
    expect(aktifSegmentIndeksi(SEGMENTLER, 6)).toBe(-1);
    expect(aktifSegmentIndeksi(SEGMENTLER, 25)).toBe(-1);
    expect(aktifSegmentIndeksi([], 1)).toBe(-1);
  });

  it("binlerce segmentte de doğru sonuç verir", () => {
    const cok: Segment[] = Array.from({ length: 5000 }, (_, i) => ({
      bas: i * 2,
      bit: i * 2 + 1.5,
      kod: "K1",
    }));
    expect(aktifSegmentIndeksi(cok, 4321.2)).toBe(2160);
    expect(aktifSegmentIndeksi(cok, 4321.8)).toBe(-1);
  });
});

describe("zaman ve süre yazımı", () => {
  it("zamanEtiketi dakika:saniye ve saatli biçim üretir", () => {
    expect(zamanEtiketi(134)).toBe("02:14");
    expect(zamanEtiketi(0)).toBe("00:00");
    expect(zamanEtiketi(3725)).toBe("1:02:05");
    expect(zamanEtiketi(-3)).toBe("00:00");
  });

  it("sureYazisi kısa ve uzun süreleri Türkçe yazar", () => {
    expect(sureYazisi(8.3)).toBe("8,3 sn");
    expect(sureYazisi(65)).toBe("1 dk 05 sn");
    expect(sureYazisi(211)).toBe("3 dk 31 sn");
  });
});

describe("sayilariAyir", () => {
  it("özet cümlesindeki sayıları ayırır, ondalık virgülü korur", () => {
    const parcalar = sayilariAyir("Kayıtta 3 kişi, %60,9 pay, 05 sn");
    const sayilar = parcalar.filter((p) => p.tip === "sayi");
    expect(sayilar.map((p) => p.deger)).toEqual([3, 60.9, 5]);
    expect(sayilar[1].ondalik).toBe(1);
    expect(sayilar[2].minHane).toBe(2);
    expect(parcalar.map((p) => p.ham).join("")).toBe("Kayıtta 3 kişi, %60,9 pay, 05 sn");
  });
});

describe("igneGorunurlugu", () => {
  it("yakın iğneleri seyreltir, ilkini her zaman gösterir", () => {
    const gorunur = igneGorunurlugu([0, 1, 2, 30, 31, 90], 1, 14);
    expect(gorunur).toEqual([true, false, false, true, false, true]);
  });

  it("yakınlaştırınca daha çok iğne görünür", () => {
    const zamanlar = [0, 1, 2, 3, 4];
    const uzak = igneGorunurlugu(zamanlar, 2, 14).filter(Boolean).length;
    const yakin = igneGorunurlugu(zamanlar, 40, 14).filter(Boolean).length;
    expect(yakin).toBeGreaterThan(uzak);
  });
});

describe("sanal liste yardımcıları", () => {
  it("sanalAralik yalnızca görünen satırları ve tamponu döndürür", () => {
    const aralik = sanalAralik(6600, 500, 66, 5000);
    expect(aralik.bit - aralik.bas).toBeLessThan(25);
    expect(aralik.bas).toBeLessThanOrEqual(100);
    expect(aralik.bit).toBeGreaterThan(107);
  });

  it("sanalAralik sınırları aşmaz", () => {
    expect(sanalAralik(0, 500, 66, 3)).toEqual({ bas: 0, bit: 3 });
    expect(sanalAralik(0, 500, 66, 0)).toEqual({ bas: 0, bit: 0 });
  });

  it("ortalamaKaydirmasi satırı ortalar ve uçlarda sınırlanır", () => {
    expect(ortalamaKaydirmasi(0, 400, 66, 100)).toBe(0);
    expect(ortalamaKaydirmasi(50, 400, 66, 100)).toBe(50 * 66 - (400 - 66) / 2);
    expect(ortalamaKaydirmasi(99, 400, 66, 100)).toBe(100 * 66 - 400);
  });
});

describe("diğer yardımcılar", () => {
  it("segmentleriSirala girdiyi değiştirmeden başlangıca göre sıralar", () => {
    const girdi: Segment[] = [
      { bas: 5, bit: 6, kod: "B" },
      { bas: 1, bit: 2, kod: "A" },
    ];
    expect(segmentleriSirala(girdi).map((s) => s.kod)).toEqual(["A", "B"]);
    expect(girdi[0].kod).toBe("B");
  });

  it("degisimAciklamasi iğne ipucu biçiminde yazar", () => {
    const ad = adHaritasi([
      { kod: "K1", ad: "Konuşmacı 1" } as never,
      { kod: "K2", ad: "Konuşmacı 2" } as never,
    ]);
    expect(degisimAciklamasi({ zaman: 134, onceki: "K1", sonraki: "K2" }, ad)).toBe(
      "02:14 — Konuşmacı 1 → Konuşmacı 2"
    );
    expect(ad("K9")).toBe("K9");
  });

  it("kureCapi payla büyür ve aralıkta kalır", () => {
    expect(kureCapi(0, 60, 120)).toBe(60);
    expect(kureCapi(1, 60, 120)).toBe(120);
    expect(kureCapi(0.25, 60, 120)).toBeGreaterThan(kureCapi(0.05, 60, 120));
    expect(kureCapi(5, 60, 120)).toBe(120);
  });
});
