import { Download, FileJson2, FileSpreadsheet, FileText } from "lucide-react";
import { analizDisariUrl } from "@/api/istemci";
import type { DisariBicim } from "@/api/sozlesme";

const INDIRMELER: ReadonlyArray<{
  bicim: DisariBicim;
  ad: string;
  aciklama: string;
  Ikon: typeof FileText;
}> = [
  { bicim: "rttm", ad: "RTTM", aciklama: "Konuşmacı zamanlarını standart biçimde dışa aktarın.", Ikon: FileText },
  { bicim: "csv", ad: "CSV", aciklama: "Segmentleri tablo uygulamalarında inceleyin.", Ikon: FileSpreadsheet },
  { bicim: "json", ad: "JSON", aciklama: "Tüm analiz sonucunu uygulamalarda kullanın.", Ikon: FileJson2 },
];

export function IndirmeKartlari({ analizKimligi }: { analizKimligi: string }) {
  return (
    <section aria-labelledby="sonuc-indirmeleri-baslik" className="space-y-3">
      <div>
        <h3 id="sonuc-indirmeleri-baslik" className="text-base font-semibold text-[var(--studio-fg)]">
          Sonuç dosyaları
        </h3>
        <p className="text-xs text-[var(--studio-fg-muted)]">
          İhtiyacınıza uygun biçimi seçip indirin.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {INDIRMELER.map(({ bicim, ad, aciklama, Ikon }) => (
          <a
            key={bicim}
            href={analizDisariUrl(analizKimligi, bicim)}
            download
            className="group flex min-h-28 flex-col justify-between rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/45 p-4 transition-colors hover:border-[var(--studio-border-strong)] hover:bg-[var(--studio-accent)]/5 focus-visible:ring-2 focus-visible:ring-[var(--studio-focus)]"
          >
            <span className="flex items-center justify-between text-[var(--studio-accent)]">
              <span className="flex items-center gap-2 font-semibold text-[var(--studio-fg)]">
                <Ikon aria-hidden="true" className="h-4 w-4 text-[var(--studio-accent)]" />
                {ad}
              </span>
              <Download aria-hidden="true" className="h-4 w-4 opacity-70 group-hover:opacity-100" />
            </span>
            <span className="mt-3 text-xs leading-relaxed text-[var(--studio-fg-muted)]">
              {aciklama}
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
