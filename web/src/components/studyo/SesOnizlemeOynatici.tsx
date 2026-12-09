import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";
import WaveSurfer from "wavesurfer.js";
import { Button } from "@/components/ui/button";
import { useTema } from "@/context/TemaContext";
import { sureBicimle } from "@/lib/sure";

interface SesOnizlemeOynaticiProps {
  dosya: File;
  varsayilanSureSn: number;
}

/**
 * wavesurfer.js tabanlı ses önizleme çubuğu.
 * Tasarım kuralı gereği ses asla kendiliğinden çalmaz; yalnızca kullanıcı tıklamasıyla oynatılır.
 */
export function SesOnizlemeOynatici({
  dosya,
  varsayilanSureSn,
}: SesOnizlemeOynaticiProps) {
  const kapsayiciRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const { tema } = useTema();
  const [hazir, setHazir] = useState(false);
  const [caliyor, setCaliyor] = useState(false);
  const [gecenSn, setGecenSn] = useState(0);
  const [toplamSn, setToplamSn] = useState(varsayilanSureSn);
  const [hataVar, setHataVar] = useState(false);

  useEffect(() => {
    setToplamSn(varsayilanSureSn);
  }, [varsayilanSureSn]);

  useEffect(() => {
    const kapsayici = kapsayiciRef.current;
    if (!kapsayici || typeof URL.createObjectURL !== "function") return;

    let nesneUrl = "";
    let iptal = false;
    setHazir(false);
    setCaliyor(false);
    setGecenSn(0);
    setHataVar(false);

    try {
      nesneUrl = URL.createObjectURL(dosya);
      const ws = WaveSurfer.create({
        container: kapsayici,
        height: 36,
        barWidth: 2,
        barGap: 2,
        barRadius: 2,
        autoplay: false,
        waveColor:
          tema === "dark"
            ? "rgba(148, 163, 184, 0.42)"
            : "rgba(71, 85, 105, 0.35)",
        progressColor: tema === "dark" ? "#38BDF8" : "#0369A1",
        cursorColor: tema === "dark" ? "#2DD4BF" : "#0F766E",
        url: nesneUrl,
      });

      wsRef.current = ws;

      ws.on("ready", (sure) => {
        if (iptal) return;
        setHazir(true);
        if (Number.isFinite(sure) && sure > 0) {
          setToplamSn(sure);
        }
      });
      ws.on("timeupdate", (zaman) => {
        if (!iptal) setGecenSn(zaman);
      });
      ws.on("play", () => {
        if (!iptal) setCaliyor(true);
      });
      ws.on("pause", () => {
        if (!iptal) setCaliyor(false);
      });
      ws.on("finish", () => {
        if (!iptal) setCaliyor(false);
      });
      ws.on("error", () => {
        if (!iptal) {
          setHataVar(true);
          setHazir(false);
        }
      });

      return () => {
        iptal = true;
        ws.destroy();
        wsRef.current = null;
        if (nesneUrl) URL.revokeObjectURL(nesneUrl);
      };
    } catch {
      setHataVar(true);
      if (nesneUrl) URL.revokeObjectURL(nesneUrl);
      return undefined;
    }
  }, [dosya, tema]);

  if (hataVar) {
    return null;
  }

  const oynatDuraklat = () => {
    const ws = wsRef.current;
    if (!ws || !hazir) return;
    void ws.playPause();
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/55 px-3 py-2">
      <Button
        type="button"
        variant="glass"
        size="icon"
        disabled={!hazir}
        onClick={oynatDuraklat}
        aria-label={caliyor ? "Önizlemeyi duraklat" : "Önizlemeyi oynat"}
      >
        {caliyor ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>

      <div className="min-w-0 flex-1">
        <div ref={kapsayiciRef} className="w-full" />
      </div>

      <div className="hidden items-center gap-1.5 text-xs text-[var(--studio-fg-muted)] sm:flex font-mono-tabular">
        <Volume2 className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
        <span>
          {sureBicimle(gecenSn)} / {sureBicimle(toplamSn)}
        </span>
      </div>
    </div>
  );
}
