import { useEffect, useRef, useState } from "react";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";

interface SayarakSayiProps {
  deger: number;
  ondalik?: number;
  onEk?: string;
  sonEk?: string;
  sureMs?: number;
  className?: string;
}

export function SayarakSayi({
  deger,
  ondalik = 0,
  onEk = "",
  sonEk = "",
  sureMs = 520,
  className = "",
}: SayarakSayiProps) {
  const azaltilmis = useAzaltilmisHareket();
  const [gorunen, setGorunen] = useState<number>(deger);
  const oncekiRef = useRef<number>(deger);

  useEffect(() => {
    if (azaltilmis) {
      setGorunen(deger);
      oncekiRef.current = deger;
      return;
    }

    const baslangic = oncekiRef.current;
    const hedef = deger;
    if (Math.abs(hedef - baslangic) < 0.001) {
      setGorunen(hedef);
      return;
    }

    const basZaman = performance.now();
    let rafId = 0;

    const adim = (simdi: number) => {
      const gecen = simdi - basZaman;
      const t = Math.min(1, gecen / sureMs);
      // Yumuşak sönümlü eğri
      const e = 1 - Math.pow(1 - t, 3);
      const ara = baslangic + (hedef - baslangic) * e;
      setGorunen(ara);
      if (t < 1) {
        rafId = window.requestAnimationFrame(adim);
      } else {
        oncekiRef.current = hedef;
      }
    };

    rafId = window.requestAnimationFrame(adim);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      oncekiRef.current = hedef;
    };
  }, [azaltilmis, deger, sureMs]);

  const gosterilen = azaltilmis ? deger : gorunen;
  const bicimli =
    ondalik > 0
      ? gosterilen.toFixed(ondalik).replace(".", ",")
      : String(Math.round(gosterilen));

  return (
    <span className={`tabular-nums ${className}`}>
      {onEk}
      {bicimli}
      {sonEk}
    </span>
  );
}
