import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type TemaModu = "dark" | "light";

interface TemaBaglamDegeri {
  tema: TemaModu;
  temaAyarla: (yeni: TemaModu) => void;
  temaDegistir: () => void;
}

const TEMA_ANAHTARI = "kt_tema";

const TemaContext = createContext<TemaBaglamDegeri | null>(null);

export function TemaSaglayici({ children }: { children: ReactNode }) {
  const [tema, setTema] = useState<TemaModu>(() => {
    if (typeof window === "undefined") return "dark";
    const kayitli = window.localStorage.getItem(TEMA_ANAHTARI);
    return kayitli === "light" ? "light" : "dark";
  });

  useEffect(() => {
    const kok = document.documentElement;
    kok.dataset.theme = tema;
    kok.classList.toggle("dark", tema === "dark");
    window.localStorage.setItem(TEMA_ANAHTARI, tema);
  }, [tema]);

  const temaAyarla = useCallback((yeni: TemaModu) => {
    setTema(yeni);
  }, []);

  const temaDegistir = useCallback(() => {
    setTema((onceki) => (onceki === "dark" ? "light" : "dark"));
  }, []);

  const deger = useMemo(
    () => ({ tema, temaAyarla, temaDegistir }),
    [tema, temaAyarla, temaDegistir]
  );

  return <TemaContext.Provider value={deger}>{children}</TemaContext.Provider>;
}

export function useTema(): TemaBaglamDegeri {
  const ctx = useContext(TemaContext);
  if (!ctx) {
    throw new Error("useTema yalnızca TemaSaglayici içinde kullanılabilir.");
  }
  return ctx;
}
