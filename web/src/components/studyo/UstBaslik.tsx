import { useQuery } from "@tanstack/react-query";
import { AudioWaveform, Lock, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { saglikGetir } from "@/api/istemci";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GecmisPaneli } from "@/components/studyo/GecmisPaneli";
import { useOturum } from "@/context/OturumContext";
import { useTema } from "@/context/TemaContext";

export function UstBaslik() {
  const { tema, temaDegistir } = useTema();
  const { oturumAcik, kilitle } = useOturum();

  const saglikSorgu = useQuery({
    queryKey: ["saglik"],
    queryFn: saglikGetir,
    enabled: oturumAcik,
    staleTime: 30_000,
    retry: 1,
    // Modeller ısınırken (hazir=false) durum rozeti kendiliğinden güncellensin
    refetchInterval: (sorgu) => (sorgu.state.data?.hazir === false ? 2000 : false),
  });

  const cihazEtiketi = saglikSorgu.data
    ? saglikSorgu.data.gpu_adi
      ? saglikSorgu.data.gpu_adi
      : saglikSorgu.data.cihaz.toUpperCase()
    : null;

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2.5 rounded-xl py-1 pr-2 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--studio-accent)]/35 bg-[var(--studio-accent)]/12 text-[var(--studio-accent)]">
            <AudioWaveform className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold tracking-tight text-[var(--studio-fg)] sm:text-base">
              Konuşmacı Tespiti
            </span>
            <span className="hidden text-[11px] text-[var(--studio-fg-muted)] sm:block">
              Ses Ayrıştırma Stüdyosu
            </span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/nasil-calisir"
            className="rounded-lg px-1.5 py-2 text-xs font-medium text-[var(--studio-fg-muted)] transition-colors hover:text-[var(--studio-fg)] sm:px-2 sm:text-sm"
          >
            Nasıl çalışır?
          </Link>
          {oturumAcik && saglikSorgu.data && (
            <Badge
              variant={saglikSorgu.data.hazir ? "success" : "warn"}
              className="hidden sm:inline-flex"
              title="Sunucu hazırlık durumu"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  saglikSorgu.data.hazir
                    ? "bg-[var(--studio-success)]"
                    : "bg-[var(--studio-warn)]"
                }`}
              />
              <span>
                {saglikSorgu.data.hazir ? "Hazır" : "Hazırlanıyor"}
                {cihazEtiketi ? ` · ${cihazEtiketi}` : ""}
              </span>
            </Badge>
          )}

          {oturumAcik && <GecmisPaneli />}

          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={temaDegistir}
            aria-label={
              tema === "dark" ? "Açık temaya geç" : "Koyu temaya geç"
            }
            data-testid="tema-degistir"
          >
            {tema === "dark" ? (
              <>
                <Sun className="h-4 w-4 text-[var(--studio-warn)]" />
                <span className="hidden sm:inline">Gündüz</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-[var(--studio-accent)]" />
                <span className="hidden sm:inline">Gece</span>
              </>
            )}
          </Button>

          {oturumAcik && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={kilitle}
              aria-label="Oturumu kilitle"
              title="Stüdyoyu kilitle"
            >
              <Lock className="h-4 w-4" />
              <span className="hidden md:inline">Kilitle</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
