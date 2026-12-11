import { http, HttpResponse } from "msw";
import type {
  AdGuncellemeIstegi,
  DisariBicim,
  GirisIstegi,
  Sonuc,
  YenidenAnalizIstegi,
} from "@/api/sozlesme";
import {
  ORNEK_ABJXC,
  ORNEK_KIMLIK_DESENI,
  ORNEK_LISTESI,
  ORNEK_LUVFZ,
  ORNEK_PANEL_30DK,
  ORNEK_SLDWJ,
  dosyaAdindanOrnekSonucSec,
  ornekTanimiBul,
} from "./ornekVeriler";
import { sentetikKonusmaWavUret } from "./sentetikSes";

const analizDeposu = new Map<string, Sonuc>([
  [ORNEK_SLDWJ.id, structuredClone(ORNEK_SLDWJ)],
  [ORNEK_LUVFZ.id, structuredClone(ORNEK_LUVFZ)],
  [ORNEK_ABJXC.id, structuredClone(ORNEK_ABJXC)],
  [ORNEK_PANEL_30DK.id, structuredClone(ORNEK_PANEL_30DK)],
]);
const temelAnalizDeposu = new Map<string, Sonuc>([
  [ORNEK_SLDWJ.id, structuredClone(ORNEK_SLDWJ)],
  [ORNEK_LUVFZ.id, structuredClone(ORNEK_LUVFZ)],
  [ORNEK_ABJXC.id, structuredClone(ORNEK_ABJXC)],
  [ORNEK_PANEL_30DK.id, structuredClone(ORNEK_PANEL_30DK)],
]);

export function sahteAnalizDeposuSifirla(): void {
  analizDeposu.clear();
  temelAnalizDeposu.clear();
  analizDeposu.set(ORNEK_SLDWJ.id, structuredClone(ORNEK_SLDWJ));
  analizDeposu.set(ORNEK_LUVFZ.id, structuredClone(ORNEK_LUVFZ));
  analizDeposu.set(ORNEK_ABJXC.id, structuredClone(ORNEK_ABJXC));
  analizDeposu.set(ORNEK_PANEL_30DK.id, structuredClone(ORNEK_PANEL_30DK));
  temelAnalizDeposu.set(ORNEK_SLDWJ.id, structuredClone(ORNEK_SLDWJ));
  temelAnalizDeposu.set(ORNEK_LUVFZ.id, structuredClone(ORNEK_LUVFZ));
  temelAnalizDeposu.set(ORNEK_ABJXC.id, structuredClone(ORNEK_ABJXC));
  temelAnalizDeposu.set(ORNEK_PANEL_30DK.id, structuredClone(ORNEK_PANEL_30DK));
}

const sesDeposu = new Map<string, Uint8Array>();
const ornekSesOnbellegi = new Map<string, Uint8Array>();

/** Sahte "model ısınması": sayfa açıldıktan bu süre sonra modeller hazır sayılır. */
const MODELLER_HAZIR_SURESI_MS = 6000;
const mockBaslangici = Date.now();

function modellerHazirMi(): boolean {
  return Date.now() - mockBaslangici >= MODELLER_HAZIR_SURESI_MS;
}

function hataYaniti(durum: number, kod: string, mesaj: string) {
  return HttpResponse.json({ hata: { kod, mesaj } }, { status: durum });
}

function sonucSesiUret(sonuc: Sonuc): Uint8Array {
  const kayitli = ornekSesOnbellegi.get(sonuc.id);
  if (kayitli) return kayitli;
  const wav = sentetikKonusmaWavUret(sonuc.sure_sn, sonuc.segmentler);
  ornekSesOnbellegi.set(sonuc.id, wav);
  return wav;
}

const aktifHataTetikle = new Set<string>();
let sayac = 1;

function bekle(ms: number): Promise<void> {
  return new Promise((coz) => setTimeout(coz, ms));
}

function sonucKlonla(sonuc: Sonuc): Sonuc {
  return structuredClone(sonuc);
}

function sureyiYaz(saniye: number): string {
  if (saniye < 60) return `${saniye.toFixed(1).replace(".", ",")} sn`;
  const toplam = Math.round(saniye);
  return `${Math.floor(toplam / 60)} dk ${String(toplam % 60).padStart(2, "0")} sn`;
}

function ozetCumlesiUret(sonuc: Sonuc): string {
  const ilk = sonuc.konusmacilar[0];
  if (!ilk) return "Kayıtta konuşma bulunamadı.";
  if (sonuc.konusmacilar.length === 1) {
    return `Kayıtta tek kişi konuşuyor (${ilk.ad}, ${sureyiYaz(ilk.toplam_sn)}); konuşmacı değişimi yok.`;
  }
  const yuzde = `%${(ilk.pay * 100).toFixed(1).replace(".", ",")}`;
  return (
    `Kayıtta ${sonuc.konusmacilar.length} kişi konuşuyor. En çok ${ilk.ad} konuşuyor ` +
    `(${yuzde} pay, ${sureyiYaz(ilk.toplam_sn)}). Konuşmacı ${sonuc.degisimler.length} kez değişiyor.`
  );
}

function degisimleriOlustur(sonuc: Sonuc) {
  const sirali = [...sonuc.segmentler].sort((a, b) => a.bas - b.bas || a.bit - b.bit);
  return sirali.slice(1).flatMap((segment, index) => {
    const onceki = sirali[index];
    return onceki.kod === segment.kod
      ? []
      : [{ zaman: segment.bas, onceki: onceki.kod, sonraki: segment.kod }];
  });
}

function yenidenKumele(sonuc: Sonuc, istek: YenidenAnalizIstegi): Sonuc {
  const guncel = sonucKlonla(sonuc);
  if (typeof istek.esik === "number" && Number.isFinite(istek.esik)) {
    guncel.teknik.esik = istek.esik;
  }

  if (
    typeof istek.konusmaci_sayisi !== "number" ||
    !Number.isFinite(istek.konusmaci_sayisi) ||
    istek.konusmaci_sayisi <= 0 ||
    guncel.konusmacilar.length === 0
  ) {
    return guncel;
  }

  const adet = Math.min(
    guncel.konusmacilar.length,
    10,
    Math.max(1, Math.round(istek.konusmaci_sayisi))
  );
  const siraliKisiler = [...guncel.konusmacilar].sort(
    (a, b) => b.toplam_sn - a.toplam_sn
  );
  const hedefler = siraliKisiler.slice(0, adet);
  const kodHaritasi = new Map(
    siraliKisiler.map((kisi, index) => [kisi.kod, hedefler[index % adet].kod])
  );
  guncel.segmentler = guncel.segmentler.map((segment) => ({
    ...segment,
    kod: kodHaritasi.get(segment.kod) ?? hedefler[0].kod,
  }));
  const konusanToplam = new Map(hedefler.map((kisi) => [kisi.kod, 0]));
  const enUzunlar = new Map<string, [number, number]>();
  for (const segment of guncel.segmentler) {
    const sure = segment.bit - segment.bas;
    konusanToplam.set(segment.kod, (konusanToplam.get(segment.kod) ?? 0) + sure);
    const onceki = enUzunlar.get(segment.kod);
    if (!onceki || sure > onceki[1] - onceki[0]) {
      enUzunlar.set(segment.kod, [segment.bas, segment.bit]);
    }
  }
  const toplamSure = [...konusanToplam.values()].reduce((toplam, sure) => toplam + sure, 0);
  guncel.konusmacilar = hedefler
    .map((kisi) => ({
      ...kisi,
      ad: "",
      toplam_sn: konusanToplam.get(kisi.kod) ?? 0,
      pay: toplamSure > 0 ? (konusanToplam.get(kisi.kod) ?? 0) / toplamSure : 0,
      en_uzun: enUzunlar.get(kisi.kod) ?? [0, 0],
    }))
    .sort((a, b) => b.toplam_sn - a.toplam_sn)
    .map((kisi, index) => ({ ...kisi, ad: `Konuşmacı ${index + 1}` }));
  guncel.degisimler = degisimleriOlustur(guncel);
  guncel.ozet.konusmaci_sayisi = guncel.konusmacilar.length;
  guncel.ozet.degisim_sayisi = guncel.degisimler.length;
  guncel.ozet.cumle = ozetCumlesiUret(guncel);
  return guncel;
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
      hazir: modellerHazirMi(),
      cihaz: "cpu",
      gpu_adi: null,
      sira: 0,
    });
  }),

  http.get("/api/ornekler", () => {
    // Gerçek sunucuda demo kilidi açıkken oturum çerezi olmayan istek 401 alır; arayüz bu yanıtla
    // "kilit ekranı mı, doğrudan içeri mi?" kararını verir. Sahte API oturumu sekmedeki işaretten bilir.
    const oturumVar =
      typeof window === "undefined" ||
      window.sessionStorage.getItem("kt_oturum_acik") === "1";
    if (!oturumVar) {
      return hataYaniti(401, "YETKISIZ", "Bu işlem için önce giriş yapmalısınız.");
    }
    return HttpResponse.json(ORNEK_LISTESI);
  }),

  http.post("/api/analizler", async ({ request }) => {
    const form = await request.formData();
    const dosya = form.get("dosya");
    const ornekKimlik = form.get("ornek_kimlik");
    const baglanti = form.get("baglanti");
    const konusmaciSayisi = form.get("konusmaci_sayisi");
    const esik = form.get("esik");

    const dosyaVar = dosya instanceof File;
    const ornekVar = typeof ornekKimlik === "string" && ornekKimlik !== "";
    const baglantiVar = typeof baglanti === "string" && baglanti.trim() !== "";
    const secimSayisi = [dosyaVar, ornekVar, baglantiVar].filter(Boolean).length;

    if (secimSayisi > 1) {
      return hataYaniti(
        400,
        "DOSYA_VE_ORNEK",
        "Dosya, örnek kayıt ve bağlantıdan yalnızca biri gönderilmelidir."
      );
    }
    if (secimSayisi === 0) {
      return hataYaniti(
        400,
        "DOSYA_EKSIK",
        "Analiz başlatmak için bir ses dosyası, örnek kayıt veya bağlantı seçin."
      );
    }
    if (baglantiVar && !/^https:\/\//i.test(String(baglanti).trim())) {
      return hataYaniti(400, "BAGLANTI_GECERSIZ", "Yalnızca HTTPS ses bağlantıları kabul edilir.");
    }

    const id = `anl-${Date.now().toString(36)}-${sayac++}`;
    let temelSonuc: Sonuc;
    let dosyaAdi: string;

    if (ornekVar) {
      const kimlik = String(ornekKimlik);
      if (!ORNEK_KIMLIK_DESENI.test(kimlik) || /^\.+$/.test(kimlik)) {
        return hataYaniti(
          400,
          "ORNEK_GECERSIZ",
          "Örnek kayıt kimliği yalnızca harf, rakam, nokta, tire ve alt çizgi içerebilir."
        );
      }
      const tanim = ornekTanimiBul(kimlik);
      if (!tanim) {
        return hataYaniti(404, "ORNEK_YOK", "İstenen örnek kayıt bulunamadı.");
      }
      temelSonuc = sonucKlonla(tanim.sonuc);
      dosyaAdi = tanim.ad;
    } else if (dosyaVar) {
      dosyaAdi = (dosya as File).name;
      temelSonuc = dosyaAdindanOrnekSonucSec(dosyaAdi);
    } else {
      dosyaAdi = "baglantidan-ses.wav";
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
    temelAnalizDeposu.set(id, sonucKlonla(temelSonuc));

    if (dosyaVar && (dosya as File).size > 4096) {
      sesDeposu.set(id, new Uint8Array(await (dosya as File).arrayBuffer()));
    } else {
      // Örnek kayıt ya da çok küçük/sahte dosya: sonuca uyan sentetik konuşma sesi
      sesDeposu.set(id, sonucSesiUret(temelSonuc));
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
          // 1) Sıra bilgisi: önümüzdeki iş sayısı
          gonder("sira", { konum: 2 });
          await bekle(450 * olcek);
          gonder("sira", { konum: 1 });
          await bekle(400 * olcek);
          gonder("sira", { konum: 0 });
          await bekle(150 * olcek);

          // 2) hazirlik: yalnızca modeller henüz hazır değilken ve işin en başında
          const hazirlikZorla = url.searchParams.get("hazirlik") === "1";
          if (hazirlikZorla || !modellerHazirMi()) {
            gonder("asama", {
              ad: "hazirlik",
              oran: 0,
              metin: "Modeller hazırlanıyor",
            });
            await bekle(900 * olcek);
          }

          // 3) okuma → vad → oznitelik → kumeleme
          gonder("asama", { ad: "okuma", oran: 0, metin: "Ses okunuyor" });
          await bekle(450 * olcek);
          gonder("asama", { ad: "okuma", oran: 1, metin: "Ses okundu" });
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
            oran: 0,
            metin: "Konuşma bölgeleri aranıyor",
          });
          await bekle(450 * olcek);
          gonder("asama", {
            ad: "vad",
            oran: 1,
            metin: `${sonuc.teknik.vad_bolgeleri.length} konuşma bölgesi bulundu`,
            vad_bolgeleri: sonuc.teknik.vad_bolgeleri,
          });
          await bekle(300 * olcek);

          const adimlar = [0, 0.08, 0.24, 0.43, 0.64, 0.85, 1.0];
          for (const oran of adimlar) {
            gonder("asama", {
              ad: "oznitelik",
              oran,
              metin: `Ses izleri çıkarılıyor (%${Math.round(oran * 100)})`,
            });
            await bekle(300 * olcek);
          }

          // kumeleme: 0–0,9 kümeleme, 0,9–1,0 "Sonuç hazırlanıyor"
          gonder("asama", {
            ad: "kumeleme",
            oran: 0,
            metin: "Benzer sesler gruplanıyor",
          });
          await bekle(420 * olcek);
          gonder("asama", {
            ad: "kumeleme",
            oran: 0.9,
            metin: "Sonuç hazırlanıyor",
          });
          await bekle(260 * olcek);
          for (const oran of [0.93, 0.96, 0.98]) {
            gonder("asama", { ad: "kumeleme", oran, metin: "Sonuç hazırlanıyor" });
            await bekle(160 * olcek);
          }
          gonder("asama", {
            ad: "kumeleme",
            oran: 1,
            metin: "Sonuç hazırlandı",
          });
          await bekle(200 * olcek);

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
    const kayit = sonucBulVeyaVarsayilan(id);
    const veri =
      sesDeposu.get(id) ?? (kayit ? sonucSesiUret(kayit) : sonucSesiUret(ORNEK_SLDWJ));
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
    const guncel = yenidenKumele(temelAnalizDeposu.get(id) ?? kayit, govde);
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
    guncel.konusmacilar = guncel.konusmacilar.map((k, index) => ({
      ...k,
      ad:
        typeof adlar[k.kod] === "string"
          ? adlar[k.kod].trim() || `Konuşmacı ${index + 1}`
          : k.ad,
    }));
    guncel.ozet.cumle = ozetCumlesiUret(guncel);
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
