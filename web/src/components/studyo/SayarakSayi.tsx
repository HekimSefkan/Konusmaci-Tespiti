import { useEffect, useRef, useState } from "react";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";

interface SayarakSayiProps {
  deger: number;
  ondalik?: number;
  onEk?: string;
  sonEk?: string;
  sureMs?: number;
  className?: string;
  /** "05" gibi baştaki sıfırları korumak için asgari hane sayısı */
  minHane?: number;
  /** Özel biçim (ör. süreyi dk:sn yazmak); verilirse ondalık/ek/minHane yok sayılır */
  bicimle?: (deger: number) => string;
  /** Sayarak gelmenin başlama gecikmesi (ms) */
  gecikmeMs?: number;
  /** Verilirse ilk gösterimde bu değerden `deger`'e sayar (ör. 0) */
  baslangic?: number;
}

export function SayarakSayi({
  deger,
  ondalik = 0,
  onEk = "",
  sonEk = "",
  sureMs = 520,
  className = "",
  minHane,
  bicimle,
  gecikmeMs = 0,
  baslangic,
}: SayarakSayiProps) {
  const azaltilmis = useAzaltilmisHareket();
  const [gorunen, setGorunen] = useState<number>(baslangic ?? deger);
  // Ekranda o an gösterilen değer: animasyon yarıda kesilirse oradan devam edilir
  const gorunenRef = useRef<number>(baslangic ?? deger);

  useEffect(() => {
    if (azaltilmis) {
      gorunenRef.current = deger;
      setGorunen(deger);
      return;
    }

    const bas = gorunenRef.current;
    const hedef = deger;
    if (Math.abs(hedef - bas) < 0.001) {
      gorunenRef.current = hedef;
      setGorunen(hedef);
      return;
    }

    const basZaman = performance.now() + gecikmeMs;
    let rafId = 0;

    const adim = (simdi: number) => {
      const gecen = Math.max(0, simdi - basZaman);
      const t = Math.min(1, gecen / sureMs);
      // Yumuşak sönümlü eğri
      const e = 1 - Math.pow(1 - t, 3);
      const ara = bas + (hedef - bas) * e;
      gorunenRef.current = ara;
      setGorunen(ara);
      if (t < 1) {
        rafId = window.requestAnimationFrame(adim);
      }
    };

    rafId = window.requestAnimationFrame(adim);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [azaltilmis, deger, gecikmeMs, sureMs]);

  const gosterilen = azaltilmis ? deger : gorunen;
  let bicimli: string;
  if (bicimle) {
    bicimli = bicimle(gosterilen);
  } else if (ondalik > 0) {
    bicimli = gosterilen.toFixed(ondalik).replace(".", ",");
  } else {
    bicimli = String(Math.round(gosterilen));
  }
  if (!bicimle && minHane) bicimli = bicimli.padStart(minHane, "0");

  return (
    <span className={`tabular-nums ${className}`}>
      {bicimle ? "" : onEk}
      {bicimli}
      {bicimle ? "" : sonEk}
    </span>
  );
}
