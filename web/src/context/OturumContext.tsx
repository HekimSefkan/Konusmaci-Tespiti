import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { OTURUM_BITTI_OLAYI, girisYap, oturumGecerliMi } from "@/api/istemci";

const OTURUM_ANAHTARI = "kt_oturum_acik";
/** Kullanıcı "Kilitle" dedi: sunucu çerezi (HttpOnly) silinemediğinden açılışta otomatik girilmez. */
const KILITLI_ANAHTARI = "kt_kilitli";

interface OturumBaglamDegeri {
  oturumAcik: boolean;
  /** Sayfa açılışında sunucudaki oturum denetleniyor (kilit ekranı henüz gösterilmez) */
  denetleniyor: boolean;
  girisGonder: (sifre: string) => Promise<void>;
  kilitle: () => void;
}

const OturumContext = createContext<OturumBaglamDegeri | null>(null);

function baslangicOturumu(): boolean {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(OTURUM_ANAHTARI) === "1";
}

/** Sekmede oturum işareti yoksa ve kullanıcı kilitlememişse sunucuya sorulur. */
function sunucuyaSorulmali(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.sessionStorage.getItem(OTURUM_ANAHTARI) !== "1" &&
    window.sessionStorage.getItem(KILITLI_ANAHTARI) !== "1"
  );
}

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const [oturumAcik, setOturumAcik] = useState<boolean>(baslangicOturumu);
  const [denetleniyor, setDenetleniyor] = useState<boolean>(sunucuyaSorulmali);

  const girisGonder = useCallback(async (sifre: string) => {
    await girisYap(sifre);
    window.sessionStorage.setItem(OTURUM_ANAHTARI, "1");
    window.sessionStorage.removeItem(KILITLI_ANAHTARI);
    setOturumAcik(true);
  }, []);

  const kilitle = useCallback(() => {
    window.sessionStorage.removeItem(OTURUM_ANAHTARI);
    window.sessionStorage.setItem(KILITLI_ANAHTARI, "1");
    document.cookie = "kt_oturum=; Max-Age=0; Path=/";
    setOturumAcik(false);
  }, []);

  // Açılışta: demo kilidi kapalıysa ya da çerez hâlâ geçerliyse kilit ekranı hiç gösterilmez
  useEffect(() => {
    if (!denetleniyor) return undefined;
    let iptal = false;
    void oturumGecerliMi().then((gecerli) => {
      if (iptal) return;
      if (gecerli) {
        window.sessionStorage.setItem(OTURUM_ANAHTARI, "1");
        setOturumAcik(true);
      }
      setDenetleniyor(false);
    });
    return () => {
      iptal = true;
    };
  }, [denetleniyor]);

  // Herhangi bir istek 401 YETKISIZ alırsa (çerez süresi doldu, sunucu yeniden başladı) kilit ekranına dön
  useEffect(() => {
    const oturumBitti = () => {
      window.sessionStorage.removeItem(OTURUM_ANAHTARI);
      setOturumAcik(false);
    };
    window.addEventListener(OTURUM_BITTI_OLAYI, oturumBitti);
    return () => window.removeEventListener(OTURUM_BITTI_OLAYI, oturumBitti);
  }, []);

  const deger = useMemo(
    () => ({ oturumAcik, denetleniyor, girisGonder, kilitle }),
    [oturumAcik, denetleniyor, girisGonder, kilitle]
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
