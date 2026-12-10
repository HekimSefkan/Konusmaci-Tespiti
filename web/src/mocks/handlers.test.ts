import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  ApiIstemciHatasi,
  analizBaslat,
  analizOlaylarUrl,
  analizSonucuGetir,
  ornekleriGetir,
} from "@/api/istemci";
import { ORNEK_LISTESI } from "./ornekVeriler";

interface SseOlayi {
  olay: string;
  veri: Record<string, unknown>;
}

async function olaylariOku(id: string, ek = ""): Promise<SseOlayi[]> {
  const yanit = await fetch(`${analizOlaylarUrl(id)}?hizli=1${ek}`);
  const metin = await yanit.text();
  return metin
    .split("\n\n")
    .filter((parca) => parca.trim() !== "")
    .map((parca) => {
      const olay = /^event: (.+)$/m.exec(parca)?.[1] ?? "";
      const veri = JSON.parse(/^data: (.+)$/m.exec(parca)?.[1] ?? "{}");
      return { olay, veri };
    });
}

function asamaSirasi(olaylar: SseOlayi[]): string[] {
  const sira: string[] = [];
  for (const o of olaylar) {
    if (o.olay !== "asama") continue;
    const ad = String(o.veri.ad);
    if (sira[sira.length - 1] !== ad) sira.push(ad);
  }
  return sira;
}

describe("Sahte API: örnek kayıtlar ve analiz akışı", () => {
  // jsdom'un FormData'sı Node fetch'iyle uyumlu değildir; metin alanlarını urlencoded olarak ilet.
  // (Dosya gövdeli istekler bu testlerde kullanılmaz: sunucu sözleşmesi örnek_kimlik üzerinden sınanır.)
  beforeAll(() => {
    // MSW, fetch'i server.listen() sırasında yamar; yamalı sürümü bu noktada yakala
    const gercekFetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      (girdi: RequestInfo | URL, ayar?: RequestInit) => {
        if (ayar?.body instanceof FormData) {
          const govde = new URLSearchParams();
          ayar.body.forEach((deger, anahtar) => {
            if (typeof deger === "string") govde.append(anahtar, deger);
          });
          return gercekFetch(girdi, {
            ...ayar,
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: govde.toString(),
          });
        }
        return gercekFetch(girdi, ayar);
      }
    );
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("GET /api/ornekler oturum yokken 401 YETKISIZ verir (arayüz kilit ekranına döner)", async () => {
    await expect(ornekleriGetir()).rejects.toMatchObject({ durum: 401, kod: "YETKISIZ" });
  });

  it("GET /api/ornekler sözleşmedeki biçimde dört örnek döndürür", async () => {
    window.sessionStorage.setItem("kt_oturum_acik", "1");
    const liste = await ornekleriGetir();
    expect(liste).toHaveLength(4);
    for (const ornek of liste) {
      expect(typeof ornek.kimlik).toBe("string");
      expect(typeof ornek.ad).toBe("string");
      expect(typeof ornek.sure_sn).toBe("number");
      expect(typeof ornek.referansli).toBe("boolean");
    }
    expect(liste).toEqual(ORNEK_LISTESI);
  });

  it("ornek_kimlik ile analiz başlatılır ve sonuç alınır", async () => {
    const { id } = await analizBaslat({ ornek_kimlik: "abjxc_tam" });
    const sonuc = await analizSonucuGetir(id);
    expect(sonuc.ozet.konusmaci_sayisi).toBe(1);
  });

  it("baglanti ile analiz başlatılır ve bağlantıdaki ses için sonuç alınır", async () => {
    const { id } = await analizBaslat({ baglanti: "https://example.com/kayit.wav" });
    const sonuc = await analizSonucuGetir(id);
    expect(sonuc.dosya_adi).toBe("baglantidan-ses.wav");
  });

  it("birden fazla girdi birlikte ya da hiçbiri gönderilirse 400 döner", async () => {
    const dosya = new File([new Uint8Array(8)], "a.wav", { type: "audio/wav" });
    await expect(
      analizBaslat({ dosya, baglanti: "https://example.com/kayit.wav" })
    ).rejects.toMatchObject({ durum: 400, kod: "DOSYA_VE_ORNEK" });
    await expect(analizBaslat({})).rejects.toBeInstanceOf(ApiIstemciHatasi);
  });

  it("bilinmeyen örnek kimliği 404 döndürür", async () => {
    await expect(
      analizBaslat({ ornek_kimlik: "olmayan_kayit" })
    ).rejects.toMatchObject({ durum: 404, kod: "ORNEK_YOK" });
  });

  it("aşama sırası okuma → vad → oznitelik → kumeleme olur (modeller hazırken hazirlik yok)", async () => {
    // Sahte model ısınması 6 sn sürer; zamanı ileri alarak "modeller hazır" durumunu kur
    const simdi = Date.now();
    const zaman = vi.spyOn(Date, "now").mockReturnValue(simdi + 60_000);
    try {
      const { id } = await analizBaslat({ ornek_kimlik: "sldwj_000.0-090.0" });
      const olaylar = await olaylariOku(id);
      expect(asamaSirasi(olaylar)).toEqual(["okuma", "vad", "oznitelik", "kumeleme"]);
      expect(olaylar[olaylar.length - 1].olay).toBe("tamam");
    } finally {
      zaman.mockRestore();
    }
  });

  it("modeller hazır değilse hazirlik aşaması en başa eklenir", async () => {
    const { id } = await analizBaslat({ ornek_kimlik: "sldwj_000.0-090.0" });
    const olaylar = await olaylariOku(id, "&hazirlik=1");
    expect(asamaSirasi(olaylar)).toEqual([
      "hazirlik",
      "okuma",
      "vad",
      "oznitelik",
      "kumeleme",
    ]);
  });

  it("kumeleme 0,9–1,0 aralığında 'Sonuç hazırlanıyor' metnini taşır", async () => {
    const { id } = await analizBaslat({ ornek_kimlik: "luvfz_113.0-203.0" });
    const olaylar = await olaylariOku(id);
    const sonKume = olaylar.filter(
      (o) => o.olay === "asama" && o.veri.ad === "kumeleme" && Number(o.veri.oran) >= 0.9
    );
    expect(sonKume.length).toBeGreaterThan(1);
    for (const o of sonKume.slice(0, -1)) {
      expect(o.veri.metin).toBe("Sonuç hazırlanıyor");
    }
    const oranlar = olaylar
      .filter((o) => o.olay === "asama" && o.veri.ad === "kumeleme")
      .map((o) => Number(o.veri.oran));
    expect(oranlar[oranlar.length - 1]).toBe(1);
  });
});
