import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldAlert } from "lucide-react";
import { motion } from "motion/react";
import { ApiIstemciHatasi } from "@/api/istemci";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useOturum } from "@/context/OturumContext";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";

export function KilitSayfasi() {
  const { girisGonder } = useOturum();
  const azaltilmis = useAzaltilmisHareket();
  const [sifre, setSifre] = useState("");
  const [goster, setGoster] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hataMesaji, setHataMesaji] = useState<string | null>(null);

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (!sifre.trim()) {
      setHataMesaji("Lütfen stüdyo şifresini girin.");
      return;
    }
    setYukleniyor(true);
    setHataMesaji(null);
    try {
      await girisGonder(sifre);
    } catch (hata) {
      if (hata instanceof ApiIstemciHatasi) {
        setHataMesaji(hata.message);
      } else {
        setHataMesaji("Giriş isteği gönderilemedi. Bağlantınızı kontrol edin.");
      }
    } finally {
      setYukleniyor(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-4.5rem)] w-full max-w-6xl items-center justify-center px-4 py-12 sm:px-6">
      <motion.div
        initial={azaltilmis ? false : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="w-full max-w-md"
      >
        <Card className="overflow-hidden">
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--studio-accent)]/35 bg-[var(--studio-accent)]/12 text-[var(--studio-accent)]">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <CardTitle className="text-2xl tracking-[-0.03em]">
              Stüdyo Erişim Kilidi
            </CardTitle>
            <CardDescription>
              Konuşmacı tespiti demo ortamına girmek için erişim şifresini yazın.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={gonder} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="studyo-sifre"
                  className="block text-xs font-medium uppercase tracking-wider text-[var(--studio-fg-muted)]"
                >
                  Erişim Şifresi
                </label>
                <div className="relative">
                  <Input
                    id="studyo-sifre"
                    name="sifre"
                    type={goster ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Şifreyi girin"
                    value={sifre}
                    onChange={(e) => setSifre(e.target.value)}
                    disabled={yukleniyor}
                    className="pr-11"
                    aria-invalid={hataMesaji ? "true" : "false"}
                  />
                  <button
                    type="button"
                    onClick={() => setGoster((onceki) => !onceki)}
                    aria-label={goster ? "Şifreyi gizle" : "Şifreyi göster"}
                    className="absolute inset-y-0 right-1.5 my-auto flex h-8 w-8 items-center justify-center rounded-lg text-[var(--studio-fg-muted)] hover:text-[var(--studio-fg)]"
                  >
                    {goster ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {hataMesaji && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--studio-danger)]/40 bg-[var(--studio-danger)]/10 px-3.5 py-2.5 text-xs text-[var(--studio-danger)]"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{hataMesaji}</span>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={yukleniyor}
                className="w-full"
                data-testid="giris-dugmesi"
              >
                <span>{yukleniyor ? "Doğrulanıyor..." : "Kilidi aç"}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </CardContent>
        </Card>
      </motion.div>
    </main>
  );
}
