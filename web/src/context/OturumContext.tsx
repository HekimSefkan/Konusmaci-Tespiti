import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { girisYap } from "@/api/istemci";

const OTURUM_ANAHTARI = "kt_oturum_acik";

interface OturumBaglamDegeri {
  oturumAcik: boolean;
  girisGonder: (sifre: string) => Promise<void>;
  kilitle: () => void;
}

const OturumContext = createContext<OturumBaglamDegeri | null>(null);

function baslangicOturumu(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.sessionStorage.getItem(OTURUM_ANAHTARI) === "1" ||
    document.cookie.includes("kt_oturum=1")
  );
}

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const [oturumAcik, setOturumAcik] = useState<boolean>(baslangicOturumu);

  const girisGonder = useCallback(async (sifre: string) => {
    await girisYap(sifre);
    window.sessionStorage.setItem(OTURUM_ANAHTARI, "1");
    setOturumAcik(true);
  }, []);

  const kilitle = useCallback(() => {
    window.sessionStorage.removeItem(OTURUM_ANAHTARI);
    document.cookie = "kt_oturum=; Max-Age=0; Path=/";
    setOturumAcik(false);
  }, []);

  const deger = useMemo(
    () => ({ oturumAcik, girisGonder, kilitle }),
    [oturumAcik, girisGonder, kilitle]
  );

  return (
    <OturumContext.Provider value={deger}>{children}</OturumContext.Provider>
  );
}

export function useOturum(): OturumBaglamDegeri {
  const ctx = useContext(OturumContext);
  if (!ctx) {
    throw new Error("useOturum yalnızca OturumSaglayici içinde kullanılabilir.");
  }
  return ctx;
}
