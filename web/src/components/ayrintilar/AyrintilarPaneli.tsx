import type { KonusmaciBilgisi, Sonuc } from "@/api/sozlesme";
import type { SesMotoru } from "@/lib/oynatici";
import { DegisimZamanCizelgesi } from "./DegisimZamanCizelgesi";
import { IndirmeKartlari } from "./IndirmeKartlari";
import { KonusmaciAdi } from "./KonusmaciAdi";
import { SegmentTablosu } from "./SegmentTablosu";
import { YenidenAnaliz } from "./YenidenAnaliz";

interface AyrintilarPaneliProps {
  sonuc: Sonuc;
  motor: SesMotoru;
  renkBul: (kod: string) => string;
  aktifIndeks: number;
  onSonucGuncelle: (sonuc: Sonuc) => void;
  yenidenAnalizEtkin: boolean;
  yerel: boolean;
  sunucuKontroluYapiliyor: boolean;
  onSunucuKaydiniDenetle: () => void;
}

export function AyrintilarPaneli({
  sonuc,
  motor,
  renkBul,
  aktifIndeks,
  onSonucGuncelle,
  yenidenAnalizEtkin,
  yerel,
  sunucuKontroluYapiliyor,
  onSunucuKaydiniDenetle,
}: AyrintilarPaneliProps) {
  return (
    <div className="space-y-7">
      <section aria-labelledby="konusmaci-adlari-baslik" className="space-y-3">
        <div>
          <h3 id="konusmaci-adlari-baslik" className="text-base font-semibold text-[var(--studio-fg)]">
            Konuşmacı adları
          </h3>
          <p className="text-xs text-[var(--studio-fg-muted)]">
            Düzenlemek için bir ada tıklayın; değişiklik tüm sonuçta güncellenir.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {sonuc.konusmacilar.map((kisi: KonusmaciBilgisi) => (
            <li key={kisi.kod} className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: renkBul(kisi.kod) }}
              />
              <KonusmaciAdi
                analizKimligi={sonuc.id}
                konusmaci={kisi}
                onSonucGuncelle={onSonucGuncelle}
              />
            </li>
          ))}
        </ul>
      </section>

      <SegmentTablosu
        analizKimligi={sonuc.id}
        segmentler={sonuc.segmentler}
        konusmacilar={sonuc.konusmacilar}
        motor={motor}
        renkBul={renkBul}
        aktifIndeks={aktifIndeks}
        onSonucGuncelle={onSonucGuncelle}
      />
      <DegisimZamanCizelgesi
        degisimler={sonuc.degisimler}
        konusmacilar={sonuc.konusmacilar}
        motor={motor}
        renkBul={renkBul}
      />
      <YenidenAnaliz
        sonuc={sonuc}
        onSonucGuncelle={onSonucGuncelle}
        etkin={yenidenAnalizEtkin}
        yerel={yerel}
        sunucuKontroluYapiliyor={sunucuKontroluYapiliyor}
        onSunucuKaydiniDenetle={onSunucuKaydiniDenetle}
      />
      <IndirmeKartlari analizKimligi={sonuc.id} />
    </div>
  );
}
