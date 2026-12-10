import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ApiIstemciHatasi, analizYenidenCalistir } from "@/api/istemci";
import type { Sonuc } from "@/api/sozlesme";
import { Button } from "@/components/ui/button";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { cn } from "@/lib/utils";

interface YenidenAnalizProps {
  sonuc: Sonuc;
  onSonucGuncelle: (sonuc: Sonuc) => void;
  etkin?: boolean;
  yerel?: boolean;
  sunucuKontroluYapiliyor?: boolean;
  onSunucuKaydiniDenetle?: () => void;
}

export function YenidenAnaliz({
  sonuc,
  onSonucGuncelle,
  etkin = true,
  yerel = false,
  sunucuKontroluYapiliyor = false,
  onSunucuKaydiniDenetle,
}: YenidenAnalizProps) {
  const [konusmaciSayisi, setKonusmaciSayisi] = useState<number | null>(null);
  const [esik, setEsik] = useState<number | null>(sonuc.teknik.esik);
  const azaltilmis = useAzaltilmisHareket();
  const yenidenAnaliz = useMutation({
    mutationFn: () =>
      analizYenidenCalistir(sonuc.id, {
        konusmaci_sayisi: konusmaciSayisi,
        esik,
      }),
    onSuccess: onSonucGuncelle,
  });
  const onbellegiYok = yenidenAnaliz.error instanceof ApiIstemciHatasi &&
    yenidenAnaliz.error.kod === "ONBELLEK_YOK";
  const varsayilanaDon = () => {
    setKonusmaciSayisi(null);
    setEsik(null);
    yenidenAnaliz.reset();
  };

  return (
    <section aria-labelledby="yeniden-analiz-baslik" className="space-y-4">
      <div className="flex items-start gap-3">
        <SlidersHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
        <div>
          <h3 id="yeniden-analiz-baslik" className="text-base font-semibold text-[var(--studio-fg)]">
            Ayarlarla yeniden dene
          </h3>
          <p className="text-xs text-[var(--studio-fg-muted)]">
            Yalnızca konuşmacı gruplaması yeniden çalıştırılır.
          </p>
        </div>
      </div>

      {yerel && !etkin && (
        <p className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/55 px-3 py-2 text-xs text-[var(--studio-fg-muted)]">
          Yeniden analiz, sunucu kaydı doğrulandıktan sonra kullanılabilir.
        </p>
      )}

      {yerel && !etkin && onSunucuKaydiniDenetle && (
        <Button
          type="button"
          variant="outline"
          disabled={sunucuKontroluYapiliyor}
          onClick={onSunucuKaydiniDenetle}
        >
          {sunucuKontroluYapiliyor ? "Sunucu denetleniyor…" : "Sunucu kaydını denetle"}
        </Button>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm text-[var(--studio-fg)]">
          <span className="block font-medium">Konuşmacı sayısı</span>
          <select
            aria-label="Yeniden analiz konuşmacı sayısı"
            value={konusmaciSayisi ?? ""}
            disabled={!etkin || yenidenAnaliz.isPending}
            onChange={(olay) =>
              setKonusmaciSayisi(olay.target.value ? Number(olay.target.value) : null)
            }
            className="h-10 w-full rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)] px-3 text-sm text-[var(--studio-fg)]"
          >
            <option value="">Otomatik</option>
            {Array.from({ length: 10 }, (_, index) => index + 1).map((adet) => (
              <option key={adet} value={adet}>
                {adet}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5 text-sm text-[var(--studio-fg)]">
          <span className="flex items-center justify-between gap-2 font-medium">
            <span>Hassasiyet</span>
            <span className="tabular-nums text-[var(--studio-fg-muted)]">
              {esik === null ? "Otomatik" : esik.toFixed(2).replace(".", ",")}
            </span>
          </span>
          <input
            aria-label="Yeniden analiz hassasiyeti"
            type="range"
            min="0.30"
            max="0.90"
            step="0.01"
            value={esik ?? 0.62}
            disabled={!etkin || yenidenAnaliz.isPending}
            onChange={(olay) => setEsik(Number(olay.target.value))}
            className="mt-3 w-full accent-[var(--studio-accent)]"
          />
          <span className="flex justify-between text-[11px] text-[var(--studio-fg-subtle)]">
            <span>Daha az grup</span>
            <span>Daha çok grup</span>
          </span>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={!etkin || yenidenAnaliz.isPending}
          onClick={() => yenidenAnaliz.mutate()}
        >
          {yenidenAnaliz.isPending ? "Yeniden analiz ediliyor…" : "Yeniden analiz et"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!etkin || yenidenAnaliz.isPending}
          onClick={varsayilanaDon}
        >
          <RotateCcw className="h-4 w-4" />
          <span>Varsayılana dön</span>
        </Button>
      </div>

      {yenidenAnaliz.isError && (
        <div role="alert" className="rounded-xl border border-[var(--studio-danger)]/35 bg-[var(--studio-danger)]/8 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium text-[var(--studio-danger)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {onbellegiYok
              ? "Bu kaydın yeniden analiz verisi artık bellekte yok."
              : yenidenAnaliz.error.message}
          </p>
          {onbellegiYok && (
            <Button asChild variant="outline" size="sm" className="mt-3">
              <Link to="/">Bu kaydı yeniden analiz et</Link>
            </Button>
          )}
        </div>
      )}

      <div aria-live="polite" aria-label="Güncel konuşmacılar">
        <AnimatePresence mode="popLayout">
          <motion.ul
            key={sonuc.konusmacilar.map((kisi) => kisi.kod).join(",")}
            className="flex flex-wrap gap-2"
            initial={azaltilmis ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={azaltilmis ? undefined : { opacity: 0 }}
          >
            {sonuc.konusmacilar.map((kisi, index) => (
              <motion.li
                key={kisi.kod}
                layout={!azaltilmis}
                initial={azaltilmis ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={azaltilmis ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: azaltilmis ? 0 : 0.2, delay: azaltilmis ? 0 : index * 0.025 }}
                className={cn(
                  "rounded-full border border-[var(--studio-border)] px-3 py-1 text-xs text-[var(--studio-fg)]"
                )}
              >
                {kisi.ad}
              </motion.li>
            ))}
          </motion.ul>
        </AnimatePresence>
      </div>
    </section>
  );
}
