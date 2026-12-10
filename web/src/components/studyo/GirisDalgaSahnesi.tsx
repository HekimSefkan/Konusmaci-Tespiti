import { useEffect, useRef } from "react";
import { useTema } from "@/context/TemaContext";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { konusmaciRengiAl } from "@/lib/renkler";

const ORNEK_KODLAR = ["spk00", "spk01", "spk02", "spk03"] as const;

/**
 * Tek gri ham ses dalgasının merkezden geçerken renkli konuşmacı şeritlerine
 * ayrıldığı 60 fps canvas giriş animasyonu.
 */
export function GirisDalgaSahnesi() {
  const tuvalRef = useRef<HTMLCanvasElement | null>(null);
  const { tema } = useTema();
  const azaltilmis = useAzaltilmisHareket();

  useEffect(() => {
    const tuval = tuvalRef.current;
    if (!tuval) return;
    const ctx = tuval.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let genislik = 0;
    let yukseklik = 0;

    const olcekle = () => {
      const rect = tuval.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      genislik = Math.max(300, rect.width);
      yukseklik = Math.max(160, rect.height);
      tuval.width = Math.floor(genislik * dpr);
      tuval.height = Math.floor(yukseklik * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    olcekle();

    const gozlemci =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => olcekle())
        : null;
    gozlemci?.observe(tuval);

    const griRenk =
      tema === "dark" ? "rgba(148, 163, 184, 0.48)" : "rgba(71, 85, 105, 0.36)";
    const ayiriciRenk =
      tema === "dark" ? "rgba(56, 189, 248, 0.42)" : "rgba(3, 105, 161, 0.32)";
    const konusmaciRenkleri = ORNEK_KODLAR.map((kod) =>
      konusmaciRengiAl(kod, tema)
    );

    const ciz = (zamanMs: number) => {
      const t = azaltilmis ? 1.8 : zamanMs * 0.001;
      ctx.clearRect(0, 0, genislik, yukseklik);

      const cubukSayisi = Math.max(90, Math.min(200, Math.floor(genislik / 6)));
      const adimX = genislik / cubukSayisi;
      const cubukGen = Math.max(2, adimX * 0.56);
      const merkezY = yukseklik * 0.5;
      const ayrilmaMerkezi = 0.44;

      // Merkezde ince stüdyo ayrım çizgisi
      const ayrimX = genislik * ayrilmaMerkezi;
      const cizgiGrad = ctx.createLinearGradient(ayrimX, 0, ayrimX, yukseklik);
      cizgiGrad.addColorStop(0, "transparent");
      cizgiGrad.addColorStop(0.5, ayiriciRenk);
      cizgiGrad.addColorStop(1, "transparent");
      ctx.strokeStyle = cizgiGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ayrimX, 12);
      ctx.lineTo(ayrimX, yukseklik - 12);
      ctx.stroke();

      for (let i = 0; i < cubukSayisi; i += 1) {
        const oran = i / cubukSayisi;
        const x = i * adimX + (adimX - cubukGen) * 0.5;

        // Akan ses zarfı
        const akis = oran * 12 - t * 0.55;
        const zarf =
          0.24 +
          0.46 * Math.abs(Math.sin(akis * 1.15) * Math.cos(akis * 0.43)) +
          0.2 * Math.abs(Math.sin(akis * 2.7));

        // Konuşmacı seçimi (akışla birlikte kararlı bölümler)
        const bolumIndeks =
          Math.abs(Math.floor(akis * 0.42)) % ORNEK_KODLAR.length;
        const ayrisma = Math.max(
          0,
          Math.min(1, (oran - (ayrilmaMerkezi - 0.08)) / 0.16)
        );
        // Yumuşak S-eğrisi geçişi
        const yumusak = ayrisma * ayrisma * (3 - 2 * ayrisma);

        if (yumusak <= 0.02) {
          // Sol taraf: tek birleşik gri dalga
          const yuk = zarf * yukseklik * 0.64;
          ctx.fillStyle = griRenk;
          ctx.beginPath();
          ctx.roundRect(x, merkezY - yuk * 0.5, cubukGen, yuk, cubukGen * 0.5);
          ctx.fill();
        } else {
          // Sağ tarafa doğru konuşmacı şeritlerine ayrışma
          const seritSayisi = ORNEK_KODLAR.length;
          const seritAralik = (yukseklik * 0.62) / seritSayisi;
          const hedefY =
            yukseklik * 0.19 +
            bolumIndeks * seritAralik +
            seritAralik * 0.5;
          const guncelMerkezY = merkezY + (hedefY - merkezY) * yumusak;
          const yuk = zarf * (yukseklik * 0.64 * (1 - 0.58 * yumusak));

          // Önce soluk gri gölge (kaybolan birleşik dalga)
          if (yumusak < 0.95) {
            ctx.globalAlpha = 1 - yumusak;
            ctx.fillStyle = griRenk;
            const griYuk = zarf * yukseklik * 0.64;
            ctx.beginPath();
            ctx.roundRect(
              x,
              merkezY - griYuk * 0.5,
              cubukGen,
              griYuk,
              cubukGen * 0.5
            );
            ctx.fill();
          }

          // Renkli konuşmacı şeridi
          ctx.globalAlpha = 0.25 + 0.55 * yumusak;
          ctx.fillStyle = konusmaciRenkleri[bolumIndeks];
          ctx.beginPath();
          ctx.roundRect(
            x,
            guncelMerkezY - yuk * 0.5,
            cubukGen,
            Math.max(4, yuk),
            cubukGen * 0.5
          );
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      if (!azaltilmis) {
        animId = window.requestAnimationFrame(ciz);
      }
    };

    if (azaltilmis) {
      ciz(0);
    } else {
      animId = window.requestAnimationFrame(ciz);
    }

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      gozlemci?.disconnect();
    };
  }, [azaltilmis, tema]);

  return (
    <canvas
      ref={tuvalRef}
      aria-hidden="true"
      data-testid="giris-dalga-sahnesi"
      className="pointer-events-none h-full w-full select-none"
    />
  );
}
