import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { analizSonucuGetir } from "@/api/istemci";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { sureBicimle } from "@/lib/sure";

export function SonucYerTutucuSayfasi() {
  const { id = "" } = useParams();

  const sonucSorgu = useQuery({
    queryKey: ["analiz", id],
    queryFn: () => analizSonucuGetir(id),
    enabled: Boolean(id),
  });

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
      <Card data-testid="sonuc-yer-tutucu">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Analiz Tamamlandı</span>
            </Badge>
            <span className="text-xs text-[var(--studio-fg-muted)] font-mono-tabular">
              Kimlik: {id}
            </span>
          </div>
          <CardTitle className="text-2xl tracking-[-0.03em]">
            Sonuç Ekranı (Yer Tutucu)
          </CardTitle>
          <CardDescription>
            Zaman çizelgesi, konuşmacı süreleri, segment oynatıcı ve dışa aktarma
            görünümleri bir sonraki aşamada burada yer alacak.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {sonucSorgu.isLoading && (
            <p className="text-sm text-[var(--studio-fg-muted)]">
              Analiz özeti doğrulanıyor...
            </p>
          )}

          {sonucSorgu.data && (
            <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/60 p-4 text-sm">
              <p className="font-semibold text-[var(--studio-fg)]">
                {sonucSorgu.data.dosya_adi}
              </p>
              <p className="mt-1 text-[var(--studio-fg-muted)] font-mono-tabular">
                Süre: {sureBicimle(sonucSorgu.data.sure_sn)} ·{" "}
                {sonucSorgu.data.ozet.konusmaci_sayisi} konuşmacı ·{" "}
                {sonucSorgu.data.ozet.degisim_sayisi} değişim
              </p>
            </div>
          )}

          <Button asChild variant="outline">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
              <span>Yükleme ekranına dön</span>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
