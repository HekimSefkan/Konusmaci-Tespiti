import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Pencil, X } from "lucide-react";
import { konusmaciAdlariGuncelle } from "@/api/istemci";
import type { KonusmaciBilgisi, Sonuc } from "@/api/sozlesme";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface KonusmaciAdiProps {
  analizKimligi: string;
  konusmaci: KonusmaciBilgisi;
  onSonucGuncelle: (sonuc: Sonuc) => void;
}

export function KonusmaciAdi({
  analizKimligi,
  konusmaci,
  onSonucGuncelle,
}: KonusmaciAdiProps) {
  const [duzenleniyor, setDuzenleniyor] = useState(false);
  const [ad, setAd] = useState(konusmaci.ad);
  const guncelleme = useMutation({
    mutationFn: (yeniAd: string) =>
      konusmaciAdlariGuncelle(analizKimligi, { [konusmaci.kod]: yeniAd }),
    onSuccess: (sonuc) => {
      onSonucGuncelle(sonuc);
      setAd(sonuc.konusmacilar.find((kisi) => kisi.kod === konusmaci.kod)?.ad ?? ad);
      setDuzenleniyor(false);
    },
  });

  const kaydet = (olay: FormEvent<HTMLFormElement>) => {
    olay.preventDefault();
    const yeniAd = ad.trim().slice(0, 40);
    if (yeniAd !== konusmaci.ad) guncelleme.mutate(yeniAd);
    else setDuzenleniyor(false);
  };

  if (!duzenleniyor) {
    return (
      <span className="inline-flex max-w-full items-center gap-1">
        <button
          type="button"
          aria-label={`${konusmaci.ad} adını düzenle`}
          className="max-w-full truncate rounded-sm text-left font-semibold text-[var(--studio-fg)] hover:text-[var(--studio-accent)]"
          onClick={() => {
            setAd(konusmaci.ad);
            setDuzenleniyor(true);
          }}
        >
          {konusmaci.ad}
        </button>
        <Pencil aria-hidden="true" className="h-3 w-3 shrink-0 text-[var(--studio-fg-subtle)]" />
      </span>
    );
  }

  return (
    <form className="flex min-w-0 items-center gap-1" onSubmit={kaydet}>
      <Input
        autoFocus
        aria-label={`${konusmaci.ad} için yeni ad`}
        maxLength={40}
        value={ad}
        disabled={guncelleme.isPending}
        onChange={(olay) => setAd(olay.target.value)}
        onKeyDown={(olay) => {
          if (olay.key === "Escape") {
            olay.preventDefault();
            setAd(konusmaci.ad);
            setDuzenleniyor(false);
          }
        }}
        className="h-9 min-w-0 px-2"
      />
      <Button
        type="submit"
        size="icon"
        variant="ghost"
        aria-label="Adı kaydet"
        disabled={guncelleme.isPending}
      >
        <Check className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label="Düzenlemeyi iptal et"
        disabled={guncelleme.isPending}
        onClick={() => {
          setAd(konusmaci.ad);
          setDuzenleniyor(false);
        }}
      >
        <X className="h-4 w-4" />
      </Button>
      {guncelleme.isError && (
        <span role="alert" className="sr-only">
          Ad güncellenemedi.
        </span>
      )}
    </form>
  );
}
