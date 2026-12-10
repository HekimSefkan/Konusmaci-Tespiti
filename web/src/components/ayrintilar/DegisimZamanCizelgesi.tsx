import type { KonusmaciBilgisi, KonusmaciDegisimi } from "@/api/sozlesme";
import type { SesMotoru } from "@/lib/oynatici";
import { zamanEtiketi } from "@/lib/konusma";

interface DegisimZamanCizelgesiProps {
  degisimler: readonly KonusmaciDegisimi[];
  konusmacilar: readonly KonusmaciBilgisi[];
  motor: SesMotoru;
  renkBul: (kod: string) => string;
}

export function DegisimZamanCizelgesi({
  degisimler,
  konusmacilar,
  motor,
  renkBul,
}: DegisimZamanCizelgesiProps) {
  const adlar = new Map(konusmacilar.map((kisi) => [kisi.kod, kisi.ad]));
  const sirali = [...degisimler].sort((a, b) => a.zaman - b.zaman);

  return (
    <section aria-labelledby="degisim-cizelgesi-baslik" className="space-y-3">
      <div>
        <h3 id="degisim-cizelgesi-baslik" className="text-base font-semibold text-[var(--studio-fg)]">
          Konuşmacı değişimleri
        </h3>
        <p className="text-xs text-[var(--studio-fg-muted)]">
          Bir değişimi seçince kayıt iki saniye öncesinden başlar.
        </p>
      </div>
      {sirali.length === 0 ? (
        <p className="rounded-xl border border-[var(--studio-border)] px-4 py-5 text-sm text-[var(--studio-fg-muted)]">
          Bu kayıtta konuşmacı değişimi bulunmuyor.
        </p>
      ) : (
        <ol
          aria-label="Değişim zaman çizgisi"
          className="relative max-h-72 space-y-1 overflow-y-auto pl-7 before:absolute before:bottom-3 before:left-[9px] before:top-3 before:w-px before:bg-[var(--studio-border-strong)]"
        >
          {sirali.map((degisim, sira) => {
            const oncekiAd = adlar.get(degisim.onceki) ?? degisim.onceki;
            const sonrakiAd = adlar.get(degisim.sonraki) ?? degisim.sonraki;
            return (
              <li key={`${degisim.zaman}-${degisim.onceki}-${degisim.sonraki}-${sira}`} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[23px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border-2 border-[var(--studio-bg)]"
                  style={{
                    background: `linear-gradient(90deg, ${renkBul(degisim.onceki)} 0 50%, ${renkBul(degisim.sonraki)} 50% 100%)`,
                  }}
                />
                <button
                  type="button"
                  aria-label={`${zamanEtiketi(degisim.zaman)}: ${oncekiAd} → ${sonrakiAd}; 2 saniye öncesinden çal`}
                  onClick={() => void motor.buradanCal(Math.max(0, degisim.zaman - 2))}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 text-left text-sm hover:bg-[var(--studio-accent)]/8 focus-visible:ring-2 focus-visible:ring-[var(--studio-focus)]"
                >
                  <span className="min-w-0 truncate text-[var(--studio-fg)]">
                    {oncekiAd} <span aria-hidden="true">→</span> {sonrakiAd}
                  </span>
                  <time className="shrink-0 font-mono-tabular text-xs text-[var(--studio-fg-muted)]">
                    {zamanEtiketi(degisim.zaman)}
                  </time>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
