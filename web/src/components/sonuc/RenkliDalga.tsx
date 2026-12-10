import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import WaveSurfer from "wavesurfer.js";
import MinimapPlugin from "wavesurfer.js/plugins/minimap";
import RegionsPlugin from "wavesurfer.js/plugins/regions";
import type { Sonuc } from "@/api/sozlesme";
import { Button } from "@/components/ui/button";
import { useTema, type TemaModu } from "@/context/TemaContext";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import {
  aktifSegmentIndeksi,
  degisimAciklamasi,
  igneGorunurlugu,
  segmentleriSirala,
  zamanEtiketi,
} from "@/lib/konusma";
import type { SesMotoru } from "@/lib/oynatici";

interface RenkliDalgaProps {
  sonuc: Sonuc;
  motor: SesMotoru;
  renkBul: (kod: string) => string;
  adBul: (kod: string) => string;
  /** İlerleme ekranından gelindiyse gri dalga renklere soldan sağa boyanır */
  boyamaAnimasyonu: boolean;
}

interface IgneIpucu {
  x: number;
  y: number;
  metin: string;
  renk: string;
}

interface IgneNesnesi {
  kok: HTMLElement;
  zaman: number;
}

/** Yakınlaştırma basamakları: kayda sığdırılmış görünümün katları */
const YAKINLASTIRMA_BASAMAKLARI = [1, 2, 4, 8, 16, 32, 64] as const;
const EN_FAZLA_PIKSEL_SN = 320;
/** Bu süreyi aşan kayıtlarda minimap her zaman, kısalarda yalnızca yakınlaşınca görünür. */
const MINIMAP_SURE_ESIGI_SN = 180;

interface DalgaRenkleri {
  /** çalınmamış çubuklar */
  bos: string;
  /** çalınmış çubuklar */
  dolu: string;
  blend: "multiply" | "screen";
  /** dalga zemini (karışım kipiyle uyumlu uç değer) */
  zemin: string;
}

/**
 * Konuşmacı renkleri, çubuklar nötr (koyu temada beyaz, açıkta siyah) çizilip üzerine
 * konuşmacı bölgeleri `mix-blend-mode` ile bindirilerek elde edilir: çubuk renklenir,
 * zemin değişmez. Bölgeler gizlenince dalga gridir.
 */
/**
 * Renkli dalga hilesi: nötr çubuklar opak bir zemin üstünde çizilir, üzerine konuşmacı
 * renkli bölgeler karışım kipiyle (koyu: multiply, açık: screen) biner. Karışım zemini de
 * etkilediğinden zemin, bölge renginden en az farklı görünecek uç değere (neredeyse siyah /
 * beyaz) çekilir; böylece bölgelerin arkasında koyu/açık dikdörtgen izi kalmaz.
 */
function dalgaRenkleri(tema: TemaModu): DalgaRenkleri {
  return tema === "dark"
    ? {
        bos: "rgba(255,255,255,0.5)",
        dolu: "#ffffff",
        blend: "multiply",
        zemin: "#04060c",
      }
    : {
        bos: "rgba(0,0,0,0.6)",
        dolu: "#000000",
        blend: "screen",
        zemin: "#ffffff",
      };
}

function tepeVerisi(noktalar: Array<[number, number]>): number[][] {
  const ust = new Array<number>(noktalar.length);
  const alt = new Array<number>(noktalar.length);
  for (let i = 0; i < noktalar.length; i += 1) {
    alt[i] = Math.min(0, noktalar[i][0]);
    ust[i] = Math.max(0, noktalar[i][1]);
  }
  return [ust, alt];
}

/** Regions eklentisinin bölgeleri taşıyan kabı (kütüphanede özel alan olduğundan tür dönüşümüyle okunur). */
function bolgeKabini(eklenti: RegionsPlugin): HTMLElement | null {
  return (
    (eklenti as unknown as { regionsContainer?: HTMLElement }).regionsContainer ??
    null
  );
}

/**
 * wavesurfer tabanlı renkli dalga: Regions ile konuşmacı bölgeleri, Minimap ile
 * genel bakış, değişim noktalarında parlak iğneler ve yakınlaştırma.
 */
export function RenkliDalga({
  sonuc,
  motor,
  renkBul,
  adBul,
  boyamaAnimasyonu,
}: RenkliDalgaProps) {
  const { tema } = useTema();
  const azaltilmis = useAzaltilmisHareket();

  const sahneRef = useRef<HTMLDivElement | null>(null);
  const dalgaRef = useRef<HTMLDivElement | null>(null);
  const miniRef = useRef<HTMLDivElement | null>(null);
  const tarayiciRef = useRef<HTMLDivElement | null>(null);
  const imlecRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const igneRef = useRef<IgneNesnesi[]>([]);
  const boyamaYapildiRef = useRef(false);
  const basamakRef = useRef(0);

  const [hazir, setHazir] = useState(false);
  const [basamak, setBasamak] = useState(0);
  const [ipucu, setIpucu] = useState<IgneIpucu | null>(null);

  const siraliSegmentler = useMemo(
    () => segmentleriSirala(sonuc.segmentler),
    [sonuc.segmentler]
  );

  // Güncel değerleri efekt içinde okumak için (efekti gereksiz yere yeniden kurmamak adına)
  const renkBulRef = useRef(renkBul);
  const adBulRef = useRef(adBul);
  const azaltilmisRef = useRef(azaltilmis);
  const animasyonIstegiRef = useRef(boyamaAnimasyonu);
  useEffect(() => {
    renkBulRef.current = renkBul;
    adBulRef.current = adBul;
    azaltilmisRef.current = azaltilmis;
  });

  const minimapGorunur =
    sonuc.sure_sn > MINIMAP_SURE_ESIGI_SN || basamak > 0;

  // ---- wavesurfer kurulumu --------------------------------------------
  useEffect(() => {
    const kap = dalgaRef.current;
    const miniKap = miniRef.current;
    if (!kap || !miniKap) return;

    let iptal = false;
    const renkler = dalgaRenkleri(tema);
    const tepeler = tepeVerisi(sonuc.dalga.noktalar);
    const sure = Math.max(0.1, sonuc.sure_sn);

    const bolgeler = RegionsPlugin.create();
    const miniBolgeler = RegionsPlugin.create();
    const minimap = MinimapPlugin.create({
      container: miniKap,
      height: 34,
      overlayColor:
        tema === "dark" ? "rgba(56,189,248,0.16)" : "rgba(3,105,161,0.14)",
      waveColor: renkler.bos,
      progressColor: renkler.dolu,
      barWidth: 2,
      barGap: 1,
      barRadius: 1,
      normalize: true,
      cursorWidth: 0,
      plugins: [miniBolgeler],
    });

    const ws = WaveSurfer.create({
      container: kap,
      media: motor.ses,
      peaks: tepeler,
      duration: sure,
      height: 128,
      barWidth: 3,
      barGap: 2,
      barRadius: 3,
      normalize: true,
      waveColor: renkler.bos,
      progressColor: renkler.dolu,
      cursorColor: tema === "dark" ? "#38bdf8" : "#0369a1",
      cursorWidth: 2,
      dragToSeek: true,
      autoScroll: true,
      autoCenter: true,
      hideScrollbar: false,
      plugins: [bolgeler, minimap],
    });
    wsRef.current = ws;

    const bolgeleriBoya = (eklenti: RegionsPlugin): HTMLElement | null => {
      eklenti.clearRegions();
      for (const seg of siraliSegmentler) {
        const bolge = eklenti.addRegion({
          start: seg.bas,
          end: Math.max(seg.bit, seg.bas + 0.01),
          color: renkBulRef.current(seg.kod),
          drag: false,
          resize: false,
        });
        // Bölgeler yalnızca görseldir; tıklama ve sürükleme dalgaya gitsin
        if (bolge.element) bolge.element.style.pointerEvents = "none";
      }
      const kabin = bolgeKabini(eklenti);
      if (kabin) {
        kabin.style.zIndex = "4";
        kabin.style.mixBlendMode = renkler.blend;
        const sarmal = kabin.parentElement;
        if (sarmal) sarmal.style.backgroundColor = renkler.zemin;
      }
      return kabin;
    };

    const igneleriKur = () => {
      const sarmal = ws.getWrapper();
      const katman = document.createElement("div");
      Object.assign(katman.style, {
        position: "absolute",
        inset: "0",
        zIndex: "6",
        pointerEvents: "none",
      });
      const igneler: IgneNesnesi[] = [];
      for (const degisim of sonuc.degisimler) {
        const renk = renkBulRef.current(degisim.sonraki);
        const kok = document.createElement("div");
        Object.assign(kok.style, {
          position: "absolute",
          top: "0",
          bottom: "0",
          width: "0",
          left: `${(degisim.zaman / sure) * 100}%`,
        });
        const cizgi = document.createElement("div");
        Object.assign(cizgi.style, {
          position: "absolute",
          left: "-0.75px",
          top: "9px",
          bottom: "0",
          width: "1.5px",
          borderRadius: "1px",
          background: `linear-gradient(to bottom, ${renk}, transparent 82%)`,
          opacity: "0.95",
        });
        const bas = document.createElement("div");
        Object.assign(bas.style, {
          position: "absolute",
          left: "-4.5px",
          top: "0",
          width: "9px",
          height: "9px",
          borderRadius: "50%",
          background: "#ffffff",
          border: `1.5px solid ${renk}`,
          boxShadow: `0 0 8px 2px ${renk}`,
          pointerEvents: "auto",
          cursor: "help",
        });
        const vurus = document.createElement("div");
        Object.assign(vurus.style, {
          position: "absolute",
          left: "-10px",
          top: "-5px",
          width: "20px",
          height: "22px",
          pointerEvents: "auto",
          cursor: "help",
        });
        vurus.dataset.igne = "1";
        const aciklama = degisimAciklamasi(degisim, adBulRef.current);
        const goster = () => {
          const sahne = sahneRef.current;
          if (!sahne) return;
          const r = bas.getBoundingClientRect();
          const s = sahne.getBoundingClientRect();
          setIpucu({
            x: r.left + r.width / 2 - s.left,
            y: r.top - s.top,
            metin: aciklama,
            renk,
          });
        };
        vurus.addEventListener("pointerenter", goster);
        vurus.addEventListener("pointerleave", () => setIpucu(null));
        kok.append(cizgi, bas, vurus);
        katman.appendChild(kok);
        igneler.push({ kok, zaman: degisim.zaman });
      }
      sarmal.appendChild(katman);
      igneRef.current = igneler;
    };

    const igneleriSeyrelt = () => {
      const sarmal = ws.getWrapper();
      const genislik = sarmal.clientWidth || kap.clientWidth || 1;
      const gorunur = igneGorunurlugu(
        igneRef.current.map((i) => i.zaman),
        genislik / sure
      );
      igneRef.current.forEach((igne, i) => {
        igne.kok.style.display = gorunur[i] ? "block" : "none";
      });
    };

    const imlecOlayi = (olay: PointerEvent) => {
      const etiket = imlecRef.current;
      const sarmal = ws.getWrapper();
      if (!etiket || !sahneRef.current) return;
      const r = sarmal.getBoundingClientRect();
      const oran = Math.min(1, Math.max(0, (olay.clientX - r.left) / Math.max(1, r.width)));
      const zaman = oran * sure;
      const idx = aktifSegmentIndeksi(siraliSegmentler, zaman);
      const sahneR = sahneRef.current.getBoundingClientRect();
      const x = Math.min(Math.max(olay.clientX - sahneR.left, 70), sahneR.width - 70);
      etiket.style.opacity = "1";
      etiket.style.transform = `translateX(${x}px) translateX(-50%)`;
      const nokta = etiket.querySelector<HTMLElement>("[data-nokta]");
      const metin = etiket.querySelector<HTMLElement>("[data-metin]");
      if (idx >= 0) {
        const kod = siraliSegmentler[idx].kod;
        if (nokta) nokta.style.background = renkBulRef.current(kod);
        if (metin) metin.textContent = `${adBulRef.current(kod)} · ${zamanEtiketi(zaman)}`;
      } else {
        if (nokta) nokta.style.background = "transparent";
        if (metin) metin.textContent = `Sessizlik · ${zamanEtiketi(zaman)}`;
      }
    };
    const imlecKapat = () => {
      if (imlecRef.current) imlecRef.current.style.opacity = "0";
    };

    const boyamayiOynat = (
      kabinlar: Array<HTMLElement | null>,
      tarayici: HTMLElement | null
    ) => {
      const genislik = kap.clientWidth;
      const sureMs = 1700;
      const gecikmeMs = 450;
      const kabinSuresi = { duration: sureMs, delay: gecikmeMs, easing: "cubic-bezier(0.45, 0.05, 0.2, 1)", fill: "both" as const };
      for (const kabin of kabinlar) {
        if (!kabin || typeof kabin.animate !== "function") continue;
        kabin.style.clipPath = "inset(0 100% 0 0)";
        const anim = kabin.animate(
          [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }],
          kabinSuresi
        );
        void anim.finished
          .then(() => {
            kabin.style.clipPath = "";
            anim.cancel();
          })
          .catch(() => {
            kabin.style.clipPath = "";
          });
      }
      if (tarayici && typeof tarayici.animate === "function") {
        tarayici.style.opacity = "0";
        const tara = tarayici.animate(
          [
            { transform: "translateX(0px)", opacity: 0 },
            { transform: "translateX(0px)", opacity: 1, offset: 0.04 },
            { transform: `translateX(${genislik}px)`, opacity: 1, offset: 0.96 },
            { transform: `translateX(${genislik}px)`, opacity: 0 },
          ],
          kabinSuresi
        );
        void tara.finished
          .then(() => {
            tarayici.style.opacity = "0";
            tara.cancel();
          })
          .catch(() => {
            tarayici.style.opacity = "0";
          });
      }
    };

    const hazirOlunca = () => {
      if (iptal) return;
      const kabin = bolgeleriBoya(bolgeler);
      igneleriKur();
      igneleriSeyrelt();
      ws.getWrapper().addEventListener("pointermove", imlecOlayi as EventListener);
      ws.getWrapper().addEventListener("pointerleave", imlecKapat);

      const animasyonVar =
        animasyonIstegiRef.current &&
        !boyamaYapildiRef.current &&
        !azaltilmisRef.current;
      boyamaYapildiRef.current = true;
      if (animasyonVar) {
        boyamayiOynat([kabin], tarayiciRef.current);
      }
      // Kayıtlı yakınlaştırmayı koru (tema değişiminde dalga yeniden kurulur)
      if (basamakRef.current > 0) uygulaYakinlastirma(ws, basamakRef.current, kap, sure);
      setHazir(true);
    };

    ws.once("ready", hazirOlunca);
    ws.on("zoom", () => requestAnimationFrame(igneleriSeyrelt));
    ws.on("redrawcomplete", igneleriSeyrelt);

    minimap.on("ready", () => {
      if (iptal) return;
      const kabin = bolgeleriBoya(miniBolgeler);
      if (
        animasyonIstegiRef.current &&
        !azaltilmisRef.current &&
        !boyamaYapildiRef.current
      ) {
        boyamayiOynat([kabin], null);
      }
    });

    return () => {
      iptal = true;
      setHazir(false);
      setIpucu(null);
      igneRef.current = [];
      try {
        ws.destroy();
      } catch {
        // zaten yok edilmiş olabilir
      }
      wsRef.current = null;
    };
    // renk/ad işlevleri ref üzerinden okunur; yeniden kurulum yalnızca veri, motor ve tema için
  }, [motor, siraliSegmentler, sonuc.dalga.noktalar, sonuc.degisimler, sonuc.sure_sn, tema]);

  // ---- Yakınlaştırma ---------------------------------------------------
  const yakinlastir = useCallback((yeni: number) => {
    const ws = wsRef.current;
    const kap = dalgaRef.current;
    if (!ws || !kap) return;
    const sinirli = Math.min(
      YAKINLASTIRMA_BASAMAKLARI.length - 1,
      Math.max(0, yeni)
    );
    basamakRef.current = sinirli;
    setBasamak(sinirli);
    uygulaYakinlastirma(ws, sinirli, kap, Math.max(0.1, sonuc.sure_sn));
  }, [sonuc.sure_sn]);

  const enFazlaBasamak = useMemo(() => {
    const kap = dalgaRef.current;
    const genislik = kap?.clientWidth || 900;
    const sigdir = genislik / Math.max(0.1, sonuc.sure_sn);
    let en = 0;
    YAKINLASTIRMA_BASAMAKLARI.forEach((katsayi, i) => {
      if (sigdir * katsayi <= EN_FAZLA_PIKSEL_SN) en = i;
    });
    return Math.max(1, en);
    // hazir: kapsayıcı ölçülebilir olduğunda yeniden hesaplanır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazir, sonuc.sure_sn]);

  return (
    <div className="space-y-3" data-testid="renkli-dalga">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[var(--studio-fg)]">
            Konuşma nasıl aktı?
          </h2>
          <p className="text-xs text-[var(--studio-fg-muted)]">
            Dalganın rengi o an konuşan kişiyi gösterir; gri kısımlar sessizliktir.
            Parlak iğneler söz değişimlerinin yeridir.
          </p>
        </div>
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Dalga yakınlaştırma"
        >
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Uzaklaştır"
            data-testid="dalga-uzaklastir"
            disabled={!hazir || basamak === 0}
            onClick={() => yakinlastir(basamak - 1)}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Tüm kaydı sığdır"
            data-testid="dalga-sigdir"
            disabled={!hazir || basamak === 0}
            onClick={() => yakinlastir(0)}
          >
            <Maximize2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Yakınlaştır"
            data-testid="dalga-yakinlastir"
            disabled={!hazir || basamak >= enFazlaBasamak}
            onClick={() => yakinlastir(basamak + 1)}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div
        ref={sahneRef}
        style={{ backgroundColor: dalgaRenkleri(tema).zemin }}
        className="relative isolate overflow-hidden rounded-2xl border border-[var(--studio-border)] p-2 pt-4"
      >
        {/* Dalga: wavesurfer kendi gölge DOM'unda çizer */}
        <div
          ref={dalgaRef}
          role="img"
          aria-label={`Renkli ses dalgası: ${sonuc.konusmacilar.length} konuşmacının ${zamanEtiketi(sonuc.sure_sn)} süreli kayıt boyunca dağılımı`}
          data-testid="ses-dalgasi"
          className="min-h-[128px] w-full"
        />

        {/* Boyama sırasında soldan sağa süpüren ışık */}
        <div
          ref={tarayiciRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-2 h-[calc(128px+1rem)] w-px opacity-0"
          style={{
            background:
              "linear-gradient(to bottom, transparent, var(--studio-accent), transparent)",
            boxShadow: "0 0 18px 4px var(--studio-accent)",
          }}
        />

        {/* Fare altındaki konuşmacı etiketi (doğrudan DOM ile güncellenir) */}
        <div
          ref={imlecRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0.5 z-10 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--studio-border-strong)] bg-[var(--studio-glass-strong)] px-2 py-0.5 text-[11px] font-medium text-[var(--studio-fg)] opacity-0 transition-opacity"
        >
          <span
            data-nokta
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: "transparent" }}
          />
          <span data-metin className="font-mono-tabular" />
        </div>

        {/* Değişim iğnesi ipucu */}
        {ipucu && (
          <div
            role="tooltip"
            data-testid="igne-ipucu"
            className="pointer-events-none absolute z-20 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold text-[var(--studio-fg)] shadow-lg"
            style={{
              left: Math.min(
                Math.max(ipucu.x, 110),
                (sahneRef.current?.clientWidth ?? 600) - 110
              ),
              top: Math.max(2, ipucu.y - 34),
              transform: "translateX(-50%)",
              background: "var(--studio-glass-strong)",
              borderColor: ipucu.renk,
              boxShadow: `0 6px 20px -8px ${ipucu.renk}`,
            }}
          >
            {ipucu.metin}
          </div>
        )}

        {/* Minimap: uzun kayıtlarda ve yakınlaşınca görünür */}
        <div
          ref={miniRef}
          data-testid="dalga-minimap"
          className="mt-2 overflow-hidden rounded-lg"
          style={{ display: minimapGorunur ? "block" : "none" }}
        />
      </div>
    </div>
  );
}

function uygulaYakinlastirma(
  ws: WaveSurfer,
  basamak: number,
  kap: HTMLElement,
  sure: number
): void {
  try {
    if (basamak <= 0) {
      ws.zoom(0);
      return;
    }
    const sigdir = (kap.clientWidth || 900) / sure;
    ws.zoom(sigdir * YAKINLASTIRMA_BASAMAKLARI[basamak]);
  } catch {
    // Dalga henüz hazır değilse yakınlaştırma yok sayılır
  }
}
