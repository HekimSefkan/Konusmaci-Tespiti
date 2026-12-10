import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileText, Info, Microscope } from "lucide-react";
import { analizDisariUrl } from "@/api/istemci";
import type { DisariBicim, Sonuc } from "@/api/sozlesme";
import type { SesMotoru } from "@/lib/oynatici";
import { AyrintilarPaneli } from "@/components/ayrintilar/AyrintilarPaneli";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AltBolumProps {
  analizKimligi: string;
  sonuc: Sonuc;
  motor: SesMotoru;
  renkBul: (kod: string) => string;
  aktifIndeks: number;
  onSonucGuncelle: (sonuc: Sonuc) => void;
  onPencereDinle: (bas: number, bit: number) => void;
  yenidenAnalizEtkin: boolean;
  yerel: boolean;
  sunucuKontroluYapiliyor: boolean;
  onSunucuKaydiniDenetle: () => void;
}

const TeknikGorunum = lazy(() =>
  import("@/components/teknik/TeknikGorunum").then((modul) => ({
    default: modul.TeknikGorunum,
  }))
);

const INDIRME_SECENEKLERI: ReadonlyArray<{
  bicim: DisariBicim;
  ad: string;
  aciklama: string;
}> = [
  { bicim: "rttm", ad: "RTTM", aciklama: "Standart konuşmacı etiket dosyası" },
  { bicim: "csv", ad: "CSV", aciklama: "Tablo programlarında açılır" },
  { bicim: "json", ad: "JSON", aciklama: "Tüm sonuç, yazılımlar için" },
];

/** Sonuç ekranının kimlik notu, ayrıntı ve teknik katmanları ile dışa aktarma menüsü. */
export function AltBolum({
  analizKimligi,
  sonuc,
  motor,
  renkBul,
  aktifIndeks,
  onSonucGuncelle,
  onPencereDinle,
  yenidenAnalizEtkin,
  yerel,
  sunucuKontroluYapiliyor,
  onSunucuKaydiniDenetle,
}: AltBolumProps) {
  const [ayrintiAcik, setAyrintiAcik] = useState(false);
  const [teknikAcik, setTeknikAcik] = useState(false);

  return (
    <section data-testid="alt-bolum" className="space-y-4">
      <p
        data-testid="kimlik-notu"
        className="flex items-start gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/55 px-4 py-3 text-sm text-[var(--studio-fg-muted)]"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
        <span>Etiketler kişinin kimliği değildir; sistem benzer sesleri gruplar.</span>
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          data-testid="ayrintilar-dugmesi"
          aria-expanded={ayrintiAcik}
          aria-controls="ayrintilar-alani"
          onClick={() => setAyrintiAcik((a) => !a)}
        >
          <FileText className="h-4 w-4" />
          <span>Ayrıntıları göster</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-200",
              ayrintiAcik && "rotate-180"
            )}
          />
        </Button>

        <Button
          type="button"
          variant="outline"
          data-testid="teknik-dugmesi"
          aria-expanded={teknikAcik}
          aria-controls="teknik-alani"
          onClick={() => setTeknikAcik((a) => !a)}
        >
          <Microscope className="h-4 w-4" />
          <span>Teknik görünüm</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-200",
              teknikAcik && "rotate-180"
            )}
          />
        </Button>

        <IndirMenusu analizKimligi={analizKimligi} />
      </div>

      {/* Katlanır alanlar: kimlikler kapalıyken de DOM'da durur (hidden) */}
      <div
        id="ayrintilar-alani"
        data-testid="ayrintilar-alani"
        role="region"
        aria-label="Ayrıntılar"
        hidden={!ayrintiAcik}
      >
        {ayrintiAcik && (
          <div className="glass-card rounded-2xl p-4 sm:p-6">
            <AyrintilarPaneli
              sonuc={sonuc}
              motor={motor}
              renkBul={renkBul}
              aktifIndeks={aktifIndeks}
              onSonucGuncelle={onSonucGuncelle}
              yenidenAnalizEtkin={yenidenAnalizEtkin}
              yerel={yerel}
              sunucuKontroluYapiliyor={sunucuKontroluYapiliyor}
              onSunucuKaydiniDenetle={onSunucuKaydiniDenetle}
            />
          </div>
        )}
      </div>

      <div
        id="teknik-alani"
        data-testid="teknik-alani"
        role="region"
        aria-label="Teknik görünüm"
        hidden={!teknikAcik}
      >
        {teknikAcik && (
          <Suspense
            fallback={
              <p role="status" className="p-5 text-sm text-[var(--studio-fg-muted)]">
                Teknik görünüm hazırlanıyor…
              </p>
            }
          >
            <TeknikGorunum sonuc={sonuc} onPencereDinle={onPencereDinle} />
          </Suspense>
        )}
      </div>
    </section>
  );
}

function IndirMenusu({ analizKimligi }: { analizKimligi: string }) {
  const [acik, setAcik] = useState(false);
  const kokRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!acik) return undefined;
    const disTikla = (olay: PointerEvent) => {
      if (!kokRef.current?.contains(olay.target as Node)) setAcik(false);
    };
    const kacisTusu = (olay: KeyboardEvent) => {
      if (olay.key === "Escape") setAcik(false);
    };
    document.addEventListener("pointerdown", disTikla);
    document.addEventListener("keydown", kacisTusu);
    return () => {
      document.removeEventListener("pointerdown", disTikla);
      document.removeEventListener("keydown", kacisTusu);
    };
  }, [acik]);

  return (
    <div ref={kokRef} className="relative">
      <Button
        type="button"
        data-testid="indir-dugmesi"
        aria-haspopup="menu"
        aria-expanded={acik}
        onClick={() => setAcik((a) => !a)}
      >
        <Download className="h-4 w-4" />
        <span>İndir</span>
        <ChevronDown
          className={cn("h-4 w-4 transition-transform duration-200", acik && "rotate-180")}
        />
      </Button>

      {acik && (
        <div
          role="menu"
          data-testid="indir-menusu"
          className="glass-card absolute left-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-xl p-1.5"
        >
          {INDIRME_SECENEKLERI.map((secenek) => (
            <a
              key={secenek.bicim}
              role="menuitem"
              data-testid={`indir-${secenek.bicim}`}
              href={analizDisariUrl(analizKimligi, secenek.bicim)}
              download
              onClick={() => setAcik(false)}
              className="flex flex-col rounded-lg px-3 py-2 transition-colors hover:bg-[var(--studio-accent)]/10 focus-visible:bg-[var(--studio-accent)]/10"
            >
              <span className="text-sm font-semibold text-[var(--studio-fg)]">
                {secenek.ad}
              </span>
              <span className="text-xs text-[var(--studio-fg-muted)]">
                {secenek.aciklama}
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
