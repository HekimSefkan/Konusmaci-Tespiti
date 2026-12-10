import { useEffect, useState } from "react";

export function useAzaltilmisHareket(): boolean {
  const [azaltilmis, setAzaltilmis] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const medya = window.matchMedia("(prefers-reduced-motion: reduce)");
    const guncelle = () => setAzaltilmis(medya.matches);
    guncelle();
    medya.addEventListener("change", guncelle);
    return () => medya.removeEventListener("change", guncelle);
  }, []);

  return azaltilmis;
}
