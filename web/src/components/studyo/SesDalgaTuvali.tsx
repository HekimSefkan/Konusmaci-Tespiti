import { useEffect, useRef } from "react";
import type { DalgaVerisi } from "@/api/sozlesme";
import { useTema } from "@/context/TemaContext";
import { sureBicimle } from "@/lib/sure";

interface SesDalgaTuvaliProps {
  dalga: DalgaVerisi;
  sureSn: number;
  vadBolgeleri?: Array<[number, number]>;
  yukseklik?: number;
  etiket?: string;
}

/**
 * 2000 noktaya kadar ses dalgasını 60 fps uyumlu HiDPI <canvas> üzerinde çizer.
 * Konuşma bölgeleri (VAD) verildiğinde aktif konuşma aralıkları dalga üzerinde parlar.
 */
export function SesDalgaTuvali({
  dalga,
  sureSn,
  vadBolgeleri = [],
  yukseklik = 136,
  etiket = "Ses dalgası önizlemesi",
}: SesDalgaTuvaliProps) {
  const tuvalRef = useRef<HTMLCanvasElement | null>(null);
  const { tema } = useTema();

  useEffect(() => {
    const tuval = tuvalRef.current;
    if (!tuval) return;
    const ctx = tuval.getContext("2d");
    if (!ctx) return;

    const ciz = () => {
      const rect = tuval.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const genislik = Math.max(240, rect.width);
      const h = yukseklik;

      tuval.width = Math.floor(genislik * dpr);
      tuval.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, genislik, h);

      const dalgaAlt = h - 22;
      const merkezY = dalgaAlt * 0.5;
      const toplamSure = Math.max(0.1, sureSn);

      // 1. Konuşma bölgeleri (VAD) katmanı
      if (vadBolgeleri.length > 0) {
        const vadDolgu =
          tema === "dark"
            ? "rgba(45, 212, 191, 0.16)"
            : "rgba(15, 118, 110, 0.13)";
        const vadUst =
          tema === "dark"
            ? "rgba(45, 212, 191, 0.85)"
            : "rgba(15, 118, 110, 0.85)";

        for (const [bas, bit] of vadBolgeleri) {
          const x1 = Math.max(0, (bas / toplamSure) * genislik);
          const x2 = Math.min(genislik, (bit / toplamSure) * genislik);
          const w = Math.max(2, x2 - x1);
          ctx.fillStyle = vadDolgu;
          ctx.fillRect(x1, 4, w, dalgaAlt - 8);
          ctx.fillStyle = vadUst;
          ctx.fillRect(x1, 4, w, 2.5);
        }
      }

      // 2. Orta referans çizgisi
      ctx.strokeStyle =
        tema === "dark" ? "rgba(148, 179, 255, 0.16)" : "rgba(15, 23, 42, 0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, merkezY);
      ctx.lineTo(genislik, merkezY);
      ctx.stroke();

      // 3. Dalga noktaları
      const noktalar = dalga.noktalar;
      if (noktalar.length > 0) {
        const pikselSutun = Math.max(120, Math.floor(genislik));
        const bova = Math.max(1, Math.floor(noktalar.length / pikselSutun));
        const pasifRenk =
          tema === "dark"
            ? "rgba(148, 163, 184, 0.54)"
            : "rgba(71, 85, 105, 0.48)";
        const aktifRenk =
          tema === "dark"
            ? "rgba(45, 212, 191, 0.92)"
            : "rgba(15, 118, 110, 0.9)";

        const vadIcindeMi = (t: number) => {
          for (let v = 0; v < vadBolgeleri.length; v += 1) {
            if (t >= vadBolgeleri[v][0] && t <= vadBolgeleri[v][1]) {
              return true;
            }
          }
          return false;
        };

        for (let px = 0; px < pikselSutun; px += 2) {
          const idxBas = Math.min(
            noktalar.length - 1,
            Math.floor((px / pikselSutun) * noktalar.length)
          );
          const idxBit = Math.min(noktalar.length, idxBas + bova);
          let min = 0;
          let maks = 0;
          for (let j = idxBas; j < idxBit; j += 1) {
            if (noktalar[j][0] < min) min = noktalar[j][0];
            if (noktalar[j][1] > maks) maks = noktalar[j][1];
          }
          const t = (idxBas / noktalar.length) * toplamSure;
          const yUst = merkezY - maks * (dalgaAlt * 0.44);
          const yAlt = merkezY - min * (dalgaAlt * 0.44);
          const yuk = Math.max(2, yAlt - yUst);
          ctx.fillStyle =
            vadBolgeleri.length > 0 && vadIcindeMi(t) ? aktifRenk : pasifRenk;
          ctx.fillRect(px, yUst, 1.5, yuk);
        }
      }

      // 4. Zaman cetveli
      const isaretSayisi = genislik < 460 ? 4 : 6;
      ctx.fillStyle =
        tema === "dark" ? "rgba(154, 168, 199, 0.8)" : "rgba(71, 85, 105, 0.85)";
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textBaseline = "bottom";

      for (let i = 0; i <= isaretSayisi; i += 1) {
        const oran = i / isaretSayisi;
        const x = oran * genislik;
        const etiketMetin = sureBicimle(oran * toplamSure);
        ctx.textAlign =
          i === 0 ? "left" : i === isaretSayisi ? "right" : "center";
        ctx.fillText(etiketMetin, x, h - 2);
      }
    };

    ciz();

    const gozlemci =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => ciz())
        : null;
    gozlemci?.observe(tuval);

    return () => {
      gozlemci?.disconnect();
    };
  }, [dalga, sureSn, tema, vadBolgeleri, yukseklik]);

  return (
    <div className="relative w-full">
      <canvas
        ref={tuvalRef}
        role="img"
        aria-label={etiket}
        data-testid="ses-dalga-tuvali"
        style={{ height: `${yukseklik}px` }}
        className="block w-full rounded-xl"
      />
    </div>
  );
}
