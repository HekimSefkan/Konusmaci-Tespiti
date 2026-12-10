import { Check, AudioLines, Mic, Fingerprint, Users } from "lucide-react";
import { motion } from "motion/react";
import type { IslemAsamaAdi } from "@/api/sozlesme";
import { SayarakSayi } from "@/components/studyo/SayarakSayi";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { cn } from "@/lib/utils";

export type DugumDurumu = "bekliyor" | "aktif" | "tamam";

export interface IslemHattiDurumu {
  okuma: DugumDurumu;
  vad: DugumDurumu;
  oznitelik: DugumDurumu;
  kumeleme: DugumDurumu;
  oznitelikYuzde: number;
  /** kumeleme aşamasının 0–100 ilerlemesi (son %10 "Sonuç hazırlanıyor" adımıdır) */
  kumelemeYuzde: number;
  aktifAsama: IslemAsamaAdi | null;
}

interface DugumTanimi {
  anahtar: "okuma" | "vad" | "oznitelik" | "kumeleme";
  baslik: string;
  alt: string;
  ikon: typeof AudioLines;
}

const DUGUMLER: readonly DugumTanimi[] = [
  {
    anahtar: "okuma",
    baslik: "Ses okunuyor",
    alt: "16 kHz mono dönüşüm",
    ikon: AudioLines,
  },
  {
    anahtar: "vad",
    baslik: "Konuşma bölgeleri",
    alt: "Silero VAD taraması",
    ikon: Mic,
  },
  {
    anahtar: "oznitelik",
    baslik: "Ses izleri",
    alt: "ECAPA-TDNN gömmeleri",
    ikon: Fingerprint,
  },
  {
    anahtar: "kumeleme",
    baslik: "Konuşmacılar gruplanıyor",
    alt: "Kosinüs AHC kümeleme",
    ikon: Users,
  },
] as const;

export function IslemHatti({ durum }: { durum: IslemHattiDurumu }) {
  const azaltilmis = useAzaltilmisHareket();

  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-4 md:gap-3"
      aria-label="Analiz işlem hattı"
    >
      {DUGUMLER.map((dugum, indeks) => {
        const hal = durum[dugum.anahtar];
        const Ikon = dugum.ikon;
        const sonraki = DUGUMLER[indeks + 1];
        const baglantiAktif =
          hal === "tamam" ||
          (sonraki && durum[sonraki.anahtar] !== "bekliyor");

        return (
          <div key={dugum.anahtar} className="relative flex flex-col">
            {/* Düğümler arası akan ışık darbesi (masaüstü) */}
            {indeks < DUGUMLER.length - 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-7 left-[calc(50%+26px)] right-[calc(-50%+26px)] hidden h-[2px] overflow-hidden rounded-full bg-[var(--studio-border)] md:block"
              >
                {baglantiAktif && (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 240,
                      damping: 28,
                    }}
                    style={{ transformOrigin: "left center" }}
                    className="h-full w-full bg-[var(--studio-accent)]/75"
                  />
                )}
                {hal === "aktif" && !azaltilmis && (
                  <motion.div
                    animate={{ x: ["-40%", "140%"] }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.35,
                      ease: "easeInOut",
                    }}
                    className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[var(--studio-accent)] to-transparent"
                  />
                )}
              </div>
            )}

            <motion.div
              initial={azaltilmis ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                type: "spring",
                stiffness: 260,
                damping: 24,
                delay: azaltilmis ? 0 : indeks * 0.06,
              }}
              data-testid={`hat-dugumu-${dugum.anahtar}`}
              data-durum={hal}
              className={cn(
                "glass-card relative flex items-center gap-3.5 rounded-2xl p-4 md:flex-col md:items-center md:text-center",
                hal === "aktif" &&
                  "border-[var(--studio-accent)]/70 ring-1 ring-[var(--studio-accent)]/35",
                hal === "tamam" && "border-[var(--studio-success)]/55"
              )}
            >
              {/* Düğüm dairesi */}
              <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/90">
                {hal === "aktif" && !azaltilmis && (
                  <motion.span
                    aria-hidden="true"
                    animate={{ scale: [1, 1.32, 1], opacity: [0.55, 0, 0.55] }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.6,
                      ease: "easeInOut",
                    }}
                    className="absolute inset-0 rounded-full border-2 border-[var(--studio-accent)]"
                  />
                )}

                {hal === "tamam" ? (
                  <motion.span
                    initial={azaltilmis ? false : { scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 360, damping: 20 }}
                    className="flex h-full w-full items-center justify-center rounded-full bg-[var(--studio-success)]/15 text-[var(--studio-success)]"
                  >
                    <Check className="h-5 w-5 stroke-[2.5]" />
                  </motion.span>
                ) : (
                  <Ikon
                    className={cn(
                      "h-5 w-5 transition-colors",
                      hal === "aktif"
                        ? "text-[var(--studio-accent)]"
                        : "text-[var(--studio-fg-subtle)]"
                    )}
                  />
                )}
              </div>

              {/* Etiket ve yüzde */}
              <div className="min-w-0 flex-1 md:flex-none">
                <div className="flex items-center justify-between gap-2 md:justify-center">
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      hal === "bekliyor"
                        ? "text-[var(--studio-fg-muted)]"
                        : "text-[var(--studio-fg)]"
                    )}
                  >
                    {dugum.baslik}
                  </p>
                  {(dugum.anahtar === "oznitelik" || dugum.anahtar === "kumeleme") &&
                    hal !== "bekliyor" && (
                      <span
                        data-testid={`${dugum.anahtar}-yuzde`}
                        className="rounded-md bg-[var(--studio-accent)]/15 px-1.5 py-0.5 text-xs font-semibold text-[var(--studio-accent)] font-mono-tabular"
                      >
                        <SayarakSayi
                          deger={
                            hal === "tamam"
                              ? 100
                              : dugum.anahtar === "oznitelik"
                                ? durum.oznitelikYuzde
                                : durum.kumelemeYuzde
                          }
                          onEk="%"
                          sureMs={260}
                        />
                      </span>
                    )}
                </div>
                <p className="mt-0.5 text-xs text-[var(--studio-fg-muted)]">
                  {dugum.alt}
                </p>
              </div>
            </motion.div>
          </div>
        );
      })}
    </div>
  );
}
