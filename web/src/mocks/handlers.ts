import { http, HttpResponse } from "msw";
import type {
  AdGuncellemeIstegi,
  DisariBicim,
  GirisIstegi,
  Sonuc,
  YenidenAnalizIstegi,
} from "@/api/sozlesme";
import { sentetikWavOlustur } from "@/lib/sesDalga";
import {
  ORNEK_ABJXC,
  ORNEK_LUVFZ,
  ORNEK_PANEL_30DK,
  ORNEK_SLDWJ,
  dosyaAdindanOrnekSonucSec,
} from "./ornekVeriler";

const analizDeposu = new Map<string, Sonuc>([
  [ORNEK_SLDWJ.id, structuredClone(ORNEK_SLDWJ)],
  [ORNEK_LUVFZ.id, structuredClone(ORNEK_LUVFZ)],
  [ORNEK_ABJXC.id, structuredClone(ORNEK_ABJXC)],
  [ORNEK_PANEL_30DK.id, structuredClone(ORNEK_PANEL_30DK)],
]);

const sesDeposu = new Map<string, Uint8Array>();

const aktifHataTetikle = new Set<string>();
let sayac = 1;

function bekle(ms: number): Promise<void> {
  return new Promise((coz) => setTimeout(coz, ms));
}

function sonucKlonla(sonuc: Sonuc): Sonuc {
  return structuredClone(sonuc);
}

function csvUret(sonuc: Sonuc): string {
  const satirlar = ["baslangic,bitis,sure,konusmaci_kod,konusmaci_ad"];
  const adHaritasi = new Map(sonuc.konusmacilar.map((k) => [k.kod, k.ad]));
  for (const seg of sonuc.segmentler) {
    const ad = (adHaritasi.get(seg.kod) ?? seg.kod).replaceAll('"', '""');
    satirlar.push(
      `${seg.bas.toFixed(3)},${seg.bit.toFixed(3)},${(seg.bit - seg.bas).toFixed(
        3
      )},${seg.kod},"${ad}"`
    );
  }
  return satirlar.join("\n");
}

function sonucBulVeyaVarsayilan(id: string): Sonuc | null {
  return analizDeposu.get(id) ?? null;
}

export const handlers = [
  http.post("/api/giris", async ({ request }) => {
    const govde = (await request.json().catch(() => ({}))) as Partial<GirisIstegi>;
    const sifre = (govde.sifre ?? "").trim();

    if (!sifre || sifre === "yanlis" || sifre === "hatali") {
      return HttpResponse.json(
        {
          hata: {
            kod: "HATALI_SIFRE",
            mesaj: "Girdiğiniz stüdyo şifresi doğrulanamadı. Lütfen kontrol edip yeniden deneyin.",
          },
        },
        { status: 401 }
      );
    }

    return HttpResponse.json(
      { tamam: true },
      {
        status: 200,
        headers: {
          "Set-Cookie": "kt_oturum=1; Path=/; SameSite=Lax",
        },
      }
    );
  }),

  http.get("/api/saglik", () => {
    return HttpResponse.json({
      hazir: true,
      cihaz: "cpu",
      gpu_adi: null,
      sira: 0,
    });
  }),

  http.post("/api/analizler", async ({ request }) => {
    const form = await request.formData();
    const dosya = form.get("dosya");
    const ornekKimlik = form.get("ornek_kimlik");
    const konusmaciSayisi = form.get("konusmaci_sayisi");
    const esik = form.get("esik");

    if (!(dosya instanceof File) && typeof ornekKimlik !== "string") {
      return HttpResponse.json(
        {
          hata: {
            kod: "DOSYA_EKSIK",
            mesaj: "Analiz başlatmak için geçerli bir ses dosyası yükleyin.",
          },
        },
        { status: 400 }
      );
    }

    const dosyaAdi = dosya instanceof File ? dosya.name : "ornek_kayit.wav";
    const id = `anl-${Date.now().toString(36)}-${sayac++}`;

    let temelSonuc: Sonuc;
    if (typeof ornekKimlik === "string" && analizDeposu.has(ornekKimlik)) {
      temelSonuc = sonucKlonla(analizDeposu.get(ornekKimlik)!);
    } else {
      temelSonuc = dosyaAdindanOrnekSonucSec(dosyaAdi);
    }

    temelSonuc.id = id;
    temelSonuc.dosya_adi = dosyaAdi;

    if (typeof esik === "string" && Number.isFinite(Number(esik))) {
      temelSonuc.teknik.esik = Number(esik);
    }
    if (
      typeof konusmaciSayisi === "string" &&
      Number.isFinite(Number(konusmaciSayisi)) &&
      Number(konusmaciSayisi) > 0
    ) {
      const hedef = Math.max(1, Math.min(10, Math.round(Number(konusmaciSayisi))));
      temelSonuc.ozet.konusmaci_sayisi = Math.min(
        hedef,
        temelSonuc.konusmacilar.length
      );
    }

    analizDeposu.set(id, temelSonuc);

    if (dosya instanceof File && dosya.size > 0) {
      const tampon = new Uint8Array(await dosya.arrayBuffer());
      sesDeposu.set(id, tampon);
    } else {
      sesDeposu.set(id, sentetikWavOlustur(6));
    }

    if (dosyaAdi.toLowerCase().includes("hata") || dosyaAdi.toLowerCase().includes("bozuk")) {
      aktifHataTetikle.add(id);
    }

    return HttpResponse.json({ id, sira: 2 }, { status: 202 });
  }),

  http.get("/api/analizler/:id/olaylar", ({ params, request }) => {
    const id = String(params.id);
    const sonuc = sonucBulVeyaVarsayilan(id) ?? ORNEK_SLDWJ;
    const url = new URL(request.url);
    const hizli = url.searchParams.get("hizli") === "1";
    const olcek = hizli ? 0.05 : 1;

    const encoder = new TextEncoder();
    let iptal = false;

    const stream = new ReadableStream({
      async start(controller) {
        const gonder = (olay: string, veri: unknown) => {
          if (iptal) return;
          const parca = `event: ${olay}\ndata: ${JSON.stringify(veri)}\n\n`;
          controller.enqueue(encoder.encode(parca));
        };

        try {
          gonder("sira", { konum: 2 });
          await bekle(450 * olcek);

          gonder("sira", { konum: 1 });
          await bekle(400 * olcek);

          gonder("asama", {
            ad: "hazirlik",
            oran: 0.45,
            metin: "Silero VAD ve ECAPA-TDNN modelleri hazırlanıyor...",
          });
          await bekle(550 * olcek);

          gonder("asama", {
            ad: "okuma",
            oran: 0.4,
            metin: "Ses 16 kHz mono biçimine dönüştürülüyor...",
          });
          await bekle(450 * olcek);

          gonder("asama", {
            ad: "okuma",
            oran: 1,
            metin: "Ses okuma tamamlandı",
          });
          await bekle(250 * olcek);

          if (aktifHataTetikle.has(id)) {
            aktifHataTetikle.delete(id);
            gonder("hata", {
              mesaj:
                "Ses dosyası çözülemedi veya geçerli konuşma bölgesi tespit edilemedi.",
            });
            controller.close();
            return;
          }

          gonder("asama", {
            ad: "vad",
            oran: 0.5,
            metin: "Konuşma bölgeleri (Silero VAD) taranıyor...",
          });
          await bekle(550 * olcek);

          gonder("asama", {
            ad: "vad",
            oran: 1,
            metin: `${sonuc.teknik.vad_bolgeleri.length} konuşma bölgesi bulundu`,
            vad_bolgeleri: sonuc.teknik.vad_bolgeleri,
          });
          await bekle(300 * olcek);

          const adimlar = [0.08, 0.24, 0.43, 0.64, 0.85, 1.0];
          for (const oran of adimlar) {
            gonder("asama", {
              ad: "oznitelik",
              oran,
              metin: `Ses izleri çıkarılıyor (%${Math.round(oran * 100)})`,
            });
            await bekle(330 * olcek);
          }

          gonder("asama", {
            ad: "kumeleme",
            oran: 0.45,
            metin: "Konuşmacılar kosinüs uzaklıklı AHC ile gruplanıyor...",
          });
          await bekle(520 * olcek);

          gonder("asama", {
            ad: "kumeleme",
            oran: 1,
            metin: `${sonuc.konusmacilar.length} konuşmacı grubu oluşturuldu`,
          });
          await bekle(250 * olcek);

          gonder("tamam", { id });
          controller.close();
        } catch {
          if (!iptal) {
            controller.close();
          }
        }
      },
      cancel() {
        iptal = true;
      },
    });

    return new HttpResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }),

  http.get("/api/analizler/:id", ({ params }) => {
    const id = String(params.id);
    const kayit = sonucBulVeyaVarsayilan(id);
    if (!kayit) {
      return HttpResponse.json(
        {
          hata: {
            kod: "BULUNAMADI",
            mesaj: "İstenen analiz kaydı bulunamadı.",
          },
        },
        { status: 404 }
      );
    }
    return HttpResponse.json(kayit);
  }),

  http.get("/api/analizler/:id/ses", ({ params, request }) => {
    const id = String(params.id);
    const veri = sesDeposu.get(id) ?? sentetikWavOlustur(4);
    const toplam = veri.byteLength;
    const range = request.headers.get("range");

    if (range) {
      const eslesme = range.match(/bytes=(\d+)-(\d*)/);
      if (eslesme) {
        const bas = Number(eslesme[1]);
        const bit = eslesme[2] ? Math.min(toplam - 1, Number(eslesme[2])) : toplam - 1;
        const parca = veri.slice(bas, bit + 1);
        return new HttpResponse(parca, {
          status: 206,
          headers: {
            "Content-Type": "audio/wav",
            "Accept-Ranges": "bytes",
            "Content-Range": `bytes ${bas}-${bit}/${toplam}`,
            "Content-Length": String(parca.byteLength),
          },
        });
      }
    }

    return new HttpResponse(veri, {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Accept-Ranges": "bytes",
        "Content-Length": String(toplam),
      },
    });
  }),

  http.post("/api/analizler/:id/yeniden", async ({ params, request }) => {
    const id = String(params.id);
    const kayit = sonucBulVeyaVarsayilan(id);
    if (!kayit) {
      return HttpResponse.json(
        { hata: { kod: "BULUNAMADI", mesaj: "Analiz kaydı bulunamadı." } },
        { status: 404 }
      );
    }
    const govde = (await request.json().catch(() => ({}))) as YenidenAnalizIstegi;
    const guncel = sonucKlonla(kayit);
    if (typeof govde.esik === "number" && Number.isFinite(govde.esik)) {
      guncel.teknik.esik = govde.esik;
    }
    if (
      typeof govde.konusmaci_sayisi === "number" &&
      Number.isFinite(govde.konusmaci_sayisi) &&
      govde.konusmaci_sayisi > 0
    ) {
      guncel.ozet.konusmaci_sayisi = Math.min(
        Math.round(govde.konusmaci_sayisi),
        guncel.konusmacilar.length
      );
    }
    analizDeposu.set(id, guncel);
    return HttpResponse.json(guncel);
  }),

  http.patch("/api/analizler/:id/adlar", async ({ params, request }) => {
    const id = String(params.id);
    const kayit = sonucBulVeyaVarsayilan(id);
    if (!kayit) {
      return HttpResponse.json(
        { hata: { kod: "BULUNAMADI", mesaj: "Analiz kaydı bulunamadı." } },
        { status: 404 }
      );
    }
    const adlar = (await request.json().catch(() => ({}))) as AdGuncellemeIstegi;
    const guncel = sonucKlonla(kayit);
    guncel.konusmacilar = guncel.konusmacilar.map((k) => ({
      ...k,
      ad: typeof adlar[k.kod] === "string" && adlar[k.kod].trim() ? adlar[k.kod].trim() : k.ad,
    }));
    analizDeposu.set(id, guncel);
    return HttpResponse.json(guncel);
  }),

  http.get("/api/analizler/:id/disari", ({ params, request }) => {
    const id = String(params.id);
    const kayit = sonucBulVeyaVarsayilan(id);
    if (!kayit) {
      return HttpResponse.json(
        { hata: { kod: "BULUNAMADI", mesaj: "Analiz kaydı bulunamadı." } },
        { status: 404 }
      );
    }
    const url = new URL(request.url);
    const bicim = (url.searchParams.get("bicim") || "rttm") as DisariBicim;

    if (bicim === "csv") {
      return new HttpResponse(csvUret(kayit), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${id}.csv"`,
        },
      });
    }
    if (bicim === "json") {
      return HttpResponse.json(kayit, {
        headers: {
          "Content-Disposition": `attachment; filename="${id}.json"`,
        },
      });
    }
    return new HttpResponse(kayit.teknik.rttm, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${id}.rttm"`,
      },
    });
  }),
];
