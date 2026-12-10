import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useTema } from "@/context/TemaContext";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { zamanEtiketi } from "@/lib/konusma";
import type { KareBilgisi, SesMotoru } from "@/lib/oynatici";
import { cn } from "@/lib/utils";

interface OynaticiPanelProps {
  motor: SesMotoru;
  caliyor: boolean;
  /** O an konuşan kişinin rengi; kimse konuşmuyorsa null */
  aktifRenk: string | null;
  aktifAd: string | null;
  sureSn: number;
}

const HIZLAR = [0.75, 1, 1.25, 1.5, 2] as const;
const TUVAL_BOYUTU = 248;
const CUBUK_SAYISI = 72;
const IC_YARICAP = 66;

function hizEtiketi(hiz: number): string {
  return `${String(hiz).replace(".", ",")}×`;
}

/**
 * Büyük oynat düğmesi ve çevresinde dairesel ses görselleştirici:
 * frekans çubukları o an konuşanın renginde, dış halka çalma konumunu gösterir.
 * Hız seçimi ve boşluk tuşu ile oynat/duraklat burada toplanır.
 */
export function OynaticiPanel({
  motor,
  caliyor,
  aktifRenk,
  aktifAd,
  sureSn,
}: OynaticiPanelProps) {
  const { tema } = useTema();
  const azaltilmis = useAzaltilmisHareket();
  const tuvalRef = useRef<HTMLCanvasElement | null>(null);
  const renkRef = useRef<string | null>(aktifRenk);
  const sonKareRef = useRef<KareBilgisi | null>(null);
  const sonCizimRef = useRef(0);
  const [hiz, setHiz] = useState<number>(1);
  const [gecenSn, setGecenSn] = useState(0);

  useEffect(() => {
    renkRef.current = aktifRenk;
  }, [aktifRenk]);

  // Geçen süre metni: saniyede ~8 kez güncellenir
  useEffect(() => {
    let son = 0;
    const guncelle = (zaman: number) => {
      const simdi = performance.now();
      if (simdi - son < 120) return;
      son = simdi;
      setGecenSn(zaman);
    };
    guncelle(motor.zaman);
    const birinci = motor.kareyeAboneOl((kare) => guncelle(kare.zaman));
    const ikinci = motor.durumaAboneOl(() => setGecenSn(motor.zaman));
    return () => {
      birinci();
      ikinci();
    };
  }, [motor]);

  // Dairesel görselleştirici
  useEffect(() => {
    const tuval = tuvalRef.current;
    if (!tuval) return undefined;
    const ctx = tuval.getContext("2d");
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    tuval.width = Math.round(TUVAL_BOYUTU * dpr);
    tuval.height = Math.round(TUVAL_BOYUTU * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const orta = TUVAL_BOYUTU / 2;
    const notr = tema === "dark" ? "148,163,184" : "71,85,105";

    const ciz = (kare: KareBilgisi | null) => {
      ctx.clearRect(0, 0, TUVAL_BOYUTU, TUVAL_BOYUTU);
      const renk = renkRef.current ?? (tema === "dark" ? "#38bdf8" : "#0369a1");
      const sure = Math.max(0.1, motor.sure || sureSn);
      const oran = Math.min(1, (kare?.zaman ?? motor.zaman) / sure);
      const spektrum = kare?.spektrum ?? new Uint8Array(0);
      const seviye = kare?.seviye ?? 0;
      const hareketli = !azaltilmis;

      // Çalma konumu halkası
      ctx.lineCap = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(${notr},0.22)`;
      ctx.beginPath();
      ctx.arc(orta, orta, IC_YARICAP - 8, 0, Math.PI * 2);
      ctx.stroke();
      if (oran > 0) {
        ctx.strokeStyle = renk;
        ctx.beginPath();
        ctx.arc(
          orta,
          orta,
          IC_YARICAP - 8,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * oran
        );
        ctx.stroke();
      }

      // Frekans çubukları (simetrik)
      ctx.lineWidth = 3;
      for (let i = 0; i < CUBUK_SAYISI; i += 1) {
        const aci = -Math.PI / 2 + (i / CUBUK_SAYISI) * Math.PI * 2;
        const yarim = i < CUBUK_SAYISI / 2 ? i : CUBUK_SAYISI - i;
        let uzunluk = 3;
        if (hareketli && kare?.caliyor) {
          const kutu = spektrum.length
            ? spektrum[Math.min(spektrum.length - 1, 1 + Math.floor(yarim * 1.4))] / 255
            : (0.35 + 0.65 * Math.abs(Math.sin(yarim * 0.7 + (kare?.zaman ?? 0) * 6))) * seviye;
          uzunluk = 3 + Math.pow(kutu, 1.15) * 46 * (0.55 + seviye * 0.9);
        }
        const x0 = orta + Math.cos(aci) * IC_YARICAP;
        const y0 = orta + Math.sin(aci) * IC_YARICAP;
        const x1 = orta + Math.cos(aci) * (IC_YARICAP + uzunluk);
        const y1 = orta + Math.sin(aci) * (IC_YARICAP + uzunluk);
        ctx.strokeStyle =
          uzunluk > 3.5 ? renk : `rgba(${notr},0.32)`;
        ctx.globalAlpha = uzunluk > 3.5 ? 0.45 + Math.min(0.55, uzunluk / 40) : 1;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    ciz(sonKareRef.current);
    const abonelik = motor.kareyeAboneOl((kare) => {
      sonKareRef.current = kare;
      // Azaltılmış harekette konum halkası saniyede birkaç kez güncellenir
      const simdi = performance.now();
      if (azaltilmis && simdi - sonCizimRef.current < 250) return;
      sonCizimRef.current = simdi;
      ciz(kare);
    });
    return abonelik;
  }, [azaltilmis, motor, sureSn, tema, aktifRenk]);

  // Boşluk tuşu: oynat/duraklat. Düğme, bağlantı ve girdi odaktayken kendi davranışları
  // korunur; `data-bosluk-oynat` işaretli öğelerde (konuşma balonları) boşluk yine oynatır.
  useEffect(() => {
    const bosluguSayar = (olay: KeyboardEvent): boolean => {
      if (olay.code !== "Space") return false;
      if (olay.ctrlKey || olay.metaKey || olay.altKey) return false;
      const hedef = olay.target as HTMLElement | null;
      if (hedef?.closest?.("[data-bosluk-oynat]")) return true;
      const etiket = hedef?.tagName;
      return !(
        etiket === "INPUT" ||
        etiket === "TEXTAREA" ||
        etiket === "SELECT" ||
        etiket === "BUTTON" ||
        etiket === "A" ||
        hedef?.isContentEditable
      );
    };
    const tusaBasildi = (olay: KeyboardEvent) => {
      if (!bosluguSayar(olay)) return;
      olay.preventDefault();
      if (!olay.repeat) void motor.oynatDuraklat();
    };
    const tusBirakildi = (olay: KeyboardEvent) => {
      // Odaktaki düğmenin boşlukla "tıklanmasını" engelle
      if (bosluguSayar(olay)) olay.preventDefault();
    };
    window.addEventListener("keydown", tusaBasildi);
    window.addEventListener("keyup", tusBirakildi);
    return () => {
      window.removeEventListener("keydown", tusaBasildi);
      window.removeEventListener("keyup", tusBirakildi);
    };
  }, [motor]);

  const hizSec = (oran: number) => {
    setHiz(oran);
    motor.hizAyarla(oran);
  };

  const dugmeRengi = aktifRenk ?? "var(--studio-accent)";

  return (
    <div
      data-testid="oynatici-paneli"
      className="flex flex-col items-center gap-4"
    >
      <div
        className="relative"
        style={{ width: TUVAL_BOYUTU, height: TUVAL_BOYUTU, maxWidth: "100%" }}
      >
        <canvas
          ref={tuvalRef}
          aria-hidden="true"
          data-testid="ses-gorsellestirici"
          style={{ width: TUVAL_BOYUTU, height: TUVAL_BOYUTU }}
          className="absolute inset-0"
        />
        <button
          type="button"
          data-testid="oynat-dugmesi"
          data-caliyor={caliyor ? "1" : "0"}
          aria-label={caliyor ? "Duraklat" : "Oynat"}
          aria-keyshortcuts="Space"
          onClick={() => void motor.oynatDuraklat()}
          className={cn(
            "oynat-dugmesi absolute left-1/2 top-1/2 flex h-[92px] w-[92px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white outline-offset-4 transition-transform duration-200 hover:scale-[1.04] active:scale-95",
            !caliyor && !azaltilmis && "oynat-nabiz"
          )}
          style={{
            background: `radial-gradient(circle at 32% 26%, color-mix(in srgb, #fff 45%, ${dugmeRengi}), ${dugmeRengi} 58%, color-mix(in srgb, #000 28%, ${dugmeRengi}))`,
            boxShadow: `0 10px 30px -10px ${dugmeRengi}, inset 0 1px 0 rgba(255,255,255,0.35)`,
            transition: azaltilmis ? "none" : "background 0.4s ease, box-shadow 0.4s ease, transform 0.2s ease",
          }}
        >
          {caliyor ? (
            <Pause className="h-9 w-9 fill-current" />
          ) : (
            <Play className="ml-1 h-9 w-9 fill-current" />
          )}
        </button>
      </div>

      <div className="text-center">
        <p
          data-testid="gecen-sure"
          className="text-2xl font-semibold tracking-tight text-[var(--studio-fg)] font-mono-tabular"
        >
          {zamanEtiketi(gecenSn)}
          <span className="text-base font-medium text-[var(--studio-fg-subtle)]">
            {" "}
            / {zamanEtiketi(motor.sure || sureSn)}
          </span>
        </p>
        <p className="mt-0.5 h-4 text-xs text-[var(--studio-fg-muted)]">
          {caliyor && aktifAd ? `Şu an: ${aktifAd}` : "Boşluk tuşu ile oynat/duraklat"}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Oynatma hızı"
        data-testid="hiz-secimi"
        className="flex items-center gap-1 rounded-full border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 p-1"
      >
        {HIZLAR.map((oran) => (
          <button
            key={oran}
            type="button"
            role="radio"
            aria-checked={hiz === oran}
            data-testid={`hiz-${oran}`}
            onClick={() => hizSec(oran)}
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors",
              hiz === oran
                ? "bg-[var(--studio-accent)] text-[var(--studio-accent-fg)]"
                : "text-[var(--studio-fg-muted)] hover:text-[var(--studio-fg)]"
            )}
          >
            {hizEtiketi(oran)}
          </button>
        ))}
      </div>
    </div>
  );
}
