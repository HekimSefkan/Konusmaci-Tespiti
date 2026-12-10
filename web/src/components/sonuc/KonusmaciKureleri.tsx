import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Headphones, Pause } from "lucide-react";
import { motion } from "motion/react";
import type { KonusmaciBilgisi, Sonuc } from "@/api/sozlesme";
import { Button } from "@/components/ui/button";
import { KonusmaciAdi } from "@/components/ayrintilar/KonusmaciAdi";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { kureCapi, sureYazisi } from "@/lib/konusma";
import type { SesMotoru } from "@/lib/oynatici";
import { cn } from "@/lib/utils";

interface KonusmaciKureleriProps {
  analizKimligi: string;
  konusmacilar: KonusmaciBilgisi[];
  motor: SesMotoru;
  renkBul: (kod: string) => string;
  /** O an konuşan kişi (çalarken); yoksa null */
  aktifKod: string | null;
  caliyor: boolean;
  /** "Sesini dinle" ile çalınmakta olan kişi */
  dinlenenKod: string | null;
  onDinle: (kisi: KonusmaciBilgisi) => void;
  onSonucGuncelle: (sonuc: Sonuc) => void;
}

function kureAraligi(adet: number): [number, number] {
  if (adet <= 3) return [88, 132];
  if (adet <= 6) return [72, 108];
  return [60, 86];
}

/** Kart genişliği: çok kişide kartlar daralır, böylece bir satıra daha çok küre sığar */
function kartGenisligi(adet: number): number {
  if (adet <= 3) return 148;
  if (adet <= 6) return 136;
  return 124;
}

function yuzdeYazisi(pay: number): string {
  const yuzde = pay * 100;
  return `%${yuzde >= 10 ? Math.round(yuzde) : yuzde.toFixed(1).replace(".", ",")}`;
}

/**
 * Her konuşmacı için kendi renginde, yavaşça nefes alan yumuşak bir küre.
 * Çalarken konuşan kişinin küresi ses şiddetiyle büyüyüp parlar, diğerleri söner.
 * Altında animasyonla çizilen halka toplam süreyi ve konuşma payını gösterir.
 */
export function KonusmaciKureleri({
  analizKimligi,
  konusmacilar,
  motor,
  renkBul,
  aktifKod,
  caliyor,
  dinlenenKod,
  onDinle,
  onSonucGuncelle,
}: KonusmaciKureleriProps) {
  const azaltilmis = useAzaltilmisHareket();
  const hareketRef = useRef(new Map<string, HTMLElement>());
  const haleRef = useRef(new Map<string, HTMLElement>());
  const aktifRef = useRef<string | null>(aktifKod);
  const guncelOlcekRef = useRef(new Map<string, number>());
  const [halkaCizili, setHalkaCizili] = useState(false);

  useEffect(() => {
    aktifRef.current = aktifKod;
  }, [aktifKod]);

  // Halkalar küreler yerleştikten sonra çizilir
  useEffect(() => {
    const zamanlayici = window.setTimeout(
      () => setHalkaCizili(true),
      azaltilmis ? 0 : 650
    );
    return () => window.clearTimeout(zamanlayici);
  }, [azaltilmis]);

  // Ses şiddetine göre büyüme/parlama: yalnızca konuşan kişinin küresi, doğrudan DOM üzerinden
  useEffect(() => {
    if (azaltilmis) return undefined;
    return motor.kareyeAboneOl((kare) => {
      const etkin = kare.caliyor ? aktifRef.current : null;
      for (const [kod, oge] of hareketRef.current) {
        const hale = haleRef.current.get(kod);
        const hedef = kod === etkin ? 1 + kare.seviye * 0.26 : 1;
        const onceki = guncelOlcekRef.current.get(kod) ?? 1;
        const yeni = onceki + (hedef - onceki) * 0.35;
        const sonuc = Math.abs(yeni - 1) < 0.001 ? 1 : yeni;
        if (sonuc !== onceki) {
          guncelOlcekRef.current.set(kod, sonuc);
          oge.style.transform = `scale(${sonuc.toFixed(4)})`;
        }
        if (hale) {
          const parlak = kod === etkin ? 0.5 + kare.seviye * 0.5 : "";
          hale.style.opacity = String(parlak);
          hale.style.transform =
            kod === etkin ? `scale(${(1 + kare.seviye * 0.35).toFixed(3)})` : "";
        }
      }
    });
  }, [azaltilmis, motor]);

  const [enKucuk, enBuyuk] = useMemo(
    () => kureAraligi(konusmacilar.length),
    [konusmacilar.length]
  );
  const kartGenislik = kartGenisligi(konusmacilar.length);
  /** Mobilde (sm altı) yan yana sığmayan kalabalıkta yana kaydırma ipucu gösterilir */
  const kaydirilabilir = konusmacilar.length > 2;

  if (konusmacilar.length === 0) {
    return (
      <p className="text-sm text-[var(--studio-fg-muted)]">
        Bu kayıtta konuşan kimse bulunamadı.
      </p>
    );
  }

  return (
    <div data-testid="konusmaci-kureleri" className="space-y-4">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-[var(--studio-fg)]">
          Kim ne kadar konuştu?
        </h2>
        <p className="text-xs text-[var(--studio-fg-muted)]">
          Küre büyüklüğü konuşma payını gösterir. Kayıt çalarken konuşan kişinin küresi
          sesle birlikte parlar.
        </p>
      </div>

      {/* Mobilde küreler alt alta dizilmez, yana kaydırılır (az kişide ortalanır, çok kişide soldan başlar);
          geniş ekranda satırlara sarılır. Kaydırma kabı yatay kırptığından halo için dikey boşluk bırakılır. */}
      <ul
        data-testid="kureler-listesi"
        aria-label={
          kaydirilabilir ? "Konuşmacılar (yana kaydırılabilir)" : "Konuşmacılar"
        }
        tabIndex={kaydirilabilir ? 0 : undefined}
        className={cn(
          "kure-seridi -mx-1 flex gap-x-5 px-1",
          "max-sm:snap-x max-sm:snap-mandatory max-sm:overflow-x-auto max-sm:pb-3 max-sm:pt-4",
          "max-sm:[&>li:first-child]:ml-auto max-sm:[&>li:last-child]:mr-auto",
          "sm:flex-wrap sm:justify-center sm:gap-y-8"
        )}
      >
        {konusmacilar.map((kisi, sira) => {
          const renk = renkBul(kisi.kod);
          const cap = kureCapi(kisi.pay, enKucuk, enBuyuk);
          const durum = !caliyor
            ? "bos"
            : aktifKod === kisi.kod
              ? "aktif"
              : "sonuk";
          const dinleniyor = caliyor && dinlenenKod === kisi.kod;

          return (
            <motion.li
              key={kisi.kod}
              initial={azaltilmis ? false : { opacity: 0, y: 22, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                type: "spring",
                stiffness: 200,
                damping: 20,
                delay: azaltilmis ? 0 : 0.35 + sira * 0.08,
              }}
              data-testid={`konusmaci-kuresi-${kisi.kod}`}
              data-durum={durum}
              style={{ width: kartGenislik }}
              className="kure-kart flex shrink-0 snap-center flex-col items-center text-center"
            >
              {/* Küre: konum kutusu sabit, içindeki katmanlar transform/opacity ile hareket eder */}
              <div
                className="relative flex shrink-0 items-center justify-center"
                style={{ width: kartGenislik, height: enBuyuk + 12 }}
              >
                <div
                  className="relative"
                  style={{ width: cap, height: cap }}
                >
                  <div
                    ref={(el) => {
                      if (el) haleRef.current.set(kisi.kod, el);
                      else haleRef.current.delete(kisi.kod);
                    }}
                    aria-hidden="true"
                    className="kure-hale"
                    style={{ background: `radial-gradient(circle, ${renk} 0%, transparent 68%)` }}
                  />
                  <div
                    ref={(el) => {
                      if (el) hareketRef.current.set(kisi.kod, el);
                      else hareketRef.current.delete(kisi.kod);
                    }}
                    className="absolute inset-0"
                    style={{ willChange: "transform" }}
                  >
                    <div
                      aria-hidden="true"
                      className={cn("kure-govde", !azaltilmis && "kure-nefes")}
                      style={
                        {
                          "--kure-renk": renk,
                          animationDelay: `${-sira * 1.3}s`,
                        } as CSSProperties
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Ad */}
              <div className="mt-2 w-full truncate text-sm">
                <KonusmaciAdi
                  analizKimligi={analizKimligi}
                  konusmaci={kisi}
                  onSonucGuncelle={onSonucGuncelle}
                />
              </div>

              {/* Halka + süre + pay */}
              <div className="mt-1.5 flex items-center gap-2.5">
                <Halka
                  pay={kisi.pay}
                  renk={renk}
                  ciz={halkaCizili}
                  gecikmeSn={sira * 0.07}
                  azaltilmis={azaltilmis}
                />
                <div className="text-left leading-tight">
                  <p className="text-xs font-semibold text-[var(--studio-fg)] tabular-nums">
                    {sureYazisi(kisi.toplam_sn)}
                  </p>
                  <p className="text-xs text-[var(--studio-fg-muted)] tabular-nums">
                    {yuzdeYazisi(kisi.pay)} pay
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid={`sesini-dinle-${kisi.kod}`}
                aria-label={`${kisi.ad} kişisinin en uzun konuşmasını dinle`}
                className="mt-3"
                onClick={() => onDinle(kisi)}
              >
                {dinleniyor ? (
                  <Pause className="h-3.5 w-3.5" style={{ color: renk }} />
                ) : (
                  <Headphones className="h-3.5 w-3.5" style={{ color: renk }} />
                )}
                <span>{dinleniyor ? "Duraklat" : "Sesini dinle"}</span>
              </Button>
            </motion.li>
          );
        })}
      </ul>
      {kaydirilabilir && (
        <p
          data-testid="kaydirma-ipucu"
          className="text-center text-xs text-[var(--studio-fg-subtle)] sm:hidden"
        >
          ← Diğer konuşmacılar için yana kaydırın →
        </p>
      )}
    </div>
  );
}

function Halka({
  pay,
  renk,
  ciz,
  gecikmeSn,
  azaltilmis,
}: {
  pay: number;
  renk: string;
  ciz: boolean;
  gecikmeSn: number;
  azaltilmis: boolean;
}) {
  const r = 16;
  const cevre = 2 * Math.PI * r;
  const hedef = cevre * (1 - Math.min(1, Math.max(0, pay)));
  return (
    <svg
      width="42"
      height="42"
      viewBox="0 0 42 42"
      role="img"
      aria-label={`Konuşma payı ${yuzdeYazisi(pay)}`}
      className="shrink-0 -rotate-90"
    >
      <circle
        cx="21"
        cy="21"
        r={r}
        fill="none"
        stroke="var(--studio-border-strong)"
        strokeWidth="4.5"
        opacity="0.55"
      />
      <circle
        cx="21"
        cy="21"
        r={r}
        fill="none"
        stroke={renk}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray={cevre}
        strokeDashoffset={ciz ? hedef : cevre}
        style={{
          transition: azaltilmis
            ? "none"
            : `stroke-dashoffset 1.15s cubic-bezier(0.3, 0.7, 0.2, 1) ${gecikmeSn}s`,
        }}
      />
    </svg>
  );
}
