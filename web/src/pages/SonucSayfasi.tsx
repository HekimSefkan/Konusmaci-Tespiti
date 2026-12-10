import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { motion } from "motion/react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import {
  ApiIstemciHatasi,
  analizSesUrl,
  analizSonucuGetir,
  apiTabanUrlAl,
} from "@/api/istemci";
import type { KonusmaciBilgisi, Sonuc } from "@/api/sozlesme";
import { AcilisSahnesi } from "@/components/sonuc/AcilisSahnesi";
import { AltBolum } from "@/components/sonuc/AltBolum";
import { KonusmaAkisi } from "@/components/sonuc/KonusmaAkisi";
import { KonusmaciKureleri } from "@/components/sonuc/KonusmaciKureleri";
import { OynaticiPanel } from "@/components/sonuc/OynaticiPanel";
import { RenkliDalga } from "@/components/sonuc/RenkliDalga";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTema } from "@/context/TemaContext";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import {
  aktifSegmentIndeksi,
  adHaritasi,
  segmentleriSirala,
} from "@/lib/konusma";
import { SesMotoru } from "@/lib/oynatici";
import { konusmaciRengiAl } from "@/lib/renkler";

interface SonucKonumDurumu {
  ilerlemedenGeldi?: boolean;
}

export function SonucSayfasi() {
  const { id = "" } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const ilerlemedenGeldi =
    (location.state as SonucKonumDurumu | null)?.ilerlemedenGeldi === true;

  const sorgu = useQuery({
    queryKey: ["analiz", id],
    queryFn: () => analizSonucuGetir(id),
    enabled: Boolean(id),
    // 404 gibi istemci hatalarında yeniden denemenin anlamı yok
    retry: (deneme, hata) =>
      !(hata instanceof ApiIstemciHatasi && hata.durum < 500) && deneme < 2,
  });
  const sonucGuncelle = useCallback(
    (sonuc: Sonuc) => queryClient.setQueryData(["analiz", id], sonuc),
    [id, queryClient]
  );

  if (sorgu.isLoading) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <p
          data-testid="sonuc-yukleniyor"
          role="status"
          className="text-lg font-medium text-[var(--studio-fg-muted)]"
        >
          Sonuç hazırlanıyor...
        </p>
      </main>
    );
  }

  // Analiz hâlâ çalışıyorsa (ör. eski bir bağlantı) sonuç yerine canlı ilerleme gösterilir
  if (sorgu.error instanceof ApiIstemciHatasi && sorgu.error.kod === "HENUZ_HAZIR") {
    return <Navigate to={`/analiz/${encodeURIComponent(id)}/ilerleme`} replace />;
  }

  if (sorgu.isError || !sorgu.data) {
    const mesaj =
      sorgu.error instanceof ApiIstemciHatasi
        ? sorgu.error.message
        : "Sonuç alınamadı. Lütfen yeniden deneyin.";
    // Ağ kesintisi ve sunucu hatası geçicidir; kayıt bulunamadı gibi hatalar için tekrar denemek anlamsız
    const tekrarDenenebilir =
      !(sorgu.error instanceof ApiIstemciHatasi) ||
      sorgu.error.durum === 0 ||
      sorgu.error.durum >= 500;
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <Card role="alert" data-testid="sonuc-hata" className="space-y-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--studio-danger)]/15 text-[var(--studio-danger)]">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg font-semibold">Sonuç açılamadı</h1>
              <p className="text-sm text-[var(--studio-fg-muted)]">{mesaj}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {tekrarDenenebilir && (
              <Button type="button" onClick={() => void sorgu.refetch()}>
                Yeniden dene
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to="/">
                <ArrowLeft className="h-4 w-4" />
                <span>Yeni kayıt</span>
              </Link>
            </Button>
          </div>
        </Card>
      </main>
    );
  }

  return (
    <SonucSahnesi
      key={sorgu.data.id}
      sonuc={sorgu.data}
      ilerlemedenGeldi={ilerlemedenGeldi}
      onSonucGuncelle={sonucGuncelle}
    />
  );
}

function SonucSahnesi({
  sonuc,
  ilerlemedenGeldi,
  onSonucGuncelle,
}: {
  sonuc: Sonuc;
  ilerlemedenGeldi: boolean;
  onSonucGuncelle: (sonuc: Sonuc) => void;
}) {
  const { tema } = useTema();
  const azaltilmis = useAzaltilmisHareket();

  const siraliSegmentler = useMemo(
    () => segmentleriSirala(sonuc.segmentler),
    [sonuc.segmentler]
  );
  const adBul = useMemo(() => adHaritasi(sonuc.konusmacilar), [sonuc.konusmacilar]);
  const renkBul = useCallback(
    (kod: string) => konusmaciRengiAl(kod, tema),
    [tema]
  );

  // Ses motoru: oluşturma ve yok etme efektte yapılır (StrictMode çift çalıştırmasına dayanıklı)
  const [motor, setMotor] = useState<SesMotoru | null>(null);
  const sesKabiRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const yeni = new SesMotoru(
      analizSesUrl(sonuc.id),
      apiTabanUrlAl() !== ""
    );
    yeni.ses.dataset.testid = "ana-ses";
    sesKabiRef.current?.appendChild(yeni.ses);
    setMotor(yeni);
    return () => {
      yeni.yoket();
      yeni.ses.remove();
      setMotor(null);
    };
  }, [sonuc.id]);

  const [caliyor, setCaliyor] = useState(false);
  const [aktifIndeks, setAktifIndeks] = useState(-1);
  const [dinlenenKod, setDinlenenKod] = useState<string | null>(null);
  const aktifIndeksRef = useRef(-1);

  useEffect(() => {
    if (!motor) return undefined;
    const durumuOku = () => {
      const calanVar = motor.caliyor;
      setCaliyor(calanVar);
      if (!calanVar) setDinlenenKod(null);
    };
    const kareyiOku = (zaman: number) => {
      const indeks = aktifSegmentIndeksi(siraliSegmentler, zaman);
      if (indeks !== aktifIndeksRef.current) {
        aktifIndeksRef.current = indeks;
        setAktifIndeks(indeks);
      }
    };
    kareyiOku(motor.zaman);
    const bir = motor.durumaAboneOl(durumuOku);
    const iki = motor.kareyeAboneOl((kare) => kareyiOku(kare.zaman));
    return () => {
      bir();
      iki();
    };
  }, [motor, siraliSegmentler]);

  const aktifKod = aktifIndeks >= 0 ? siraliSegmentler[aktifIndeks].kod : null;

  const kisiyiDinle = useCallback(
    (kisi: KonusmaciBilgisi) => {
      if (!motor) return;
      if (motor.caliyor && dinlenenKod === kisi.kod) {
        motor.duraklat();
        return;
      }
      setDinlenenKod(kisi.kod);
      void motor.parcayiCal(kisi.en_uzun[0], kisi.en_uzun[1]);
    },
    [dinlenenKod, motor]
  );

  const giris = (gecikme: number) => ({
    initial: azaltilmis ? false : { opacity: 0, y: 26 },
    animate: { opacity: 1, y: 0 },
    transition: {
      type: "spring" as const,
      stiffness: 170,
      damping: 24,
      delay: azaltilmis ? 0 : gecikme,
    },
  });

  return (
    <motion.main
      data-testid="sonuc-sahnesi"
      initial={azaltilmis || !ilerlemedenGeldi ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 sm:pt-9"
    >
      <div ref={sesKabiRef} hidden aria-hidden="true" />

      <div className="mb-3 flex items-center justify-between">
        <Button asChild variant="ghost" size="sm">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            <span>Yeni kayıt</span>
          </Link>
        </Button>
      </div>

      <AcilisSahnesi sonuc={sonuc} />

      {motor && (
        <>
          <motion.div {...giris(0.55)} className="mt-8">
            <Card className="p-4 sm:p-5">
              <RenkliDalga
                sonuc={sonuc}
                motor={motor}
                renkBul={renkBul}
                adBul={adBul}
                boyamaAnimasyonu
              />
            </Card>
          </motion.div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <motion.div {...giris(0.7)} className="min-w-0">
              <Card className="h-full p-5 sm:p-6">
                <KonusmaciKureleri
                  analizKimligi={sonuc.id}
                  konusmacilar={sonuc.konusmacilar}
                  motor={motor}
                  renkBul={renkBul}
                  aktifKod={aktifKod}
                  caliyor={caliyor}
                  dinlenenKod={dinlenenKod}
                  onDinle={kisiyiDinle}
                  onSonucGuncelle={onSonucGuncelle}
                />
              </Card>
            </motion.div>

            <motion.div {...giris(0.8)} className="min-w-0">
              <Card className="flex h-full items-center justify-center p-5 sm:p-6">
                <OynaticiPanel
                  motor={motor}
                  caliyor={caliyor}
                  aktifRenk={aktifKod ? renkBul(aktifKod) : null}
                  aktifAd={aktifKod ? adBul(aktifKod) : null}
                  sureSn={sonuc.sure_sn}
                />
              </Card>
            </motion.div>
          </div>

          <motion.div {...giris(0.9)} className="mt-6">
            <Card className="p-4 sm:p-5">
              <KonusmaAkisi
                segmentler={siraliSegmentler}
                konusmacilar={sonuc.konusmacilar}
                motor={motor}
                renkBul={renkBul}
                adBul={adBul}
                aktifIndeks={aktifIndeks}
                caliyor={caliyor}
              />
            </Card>
          </motion.div>

          <motion.div {...giris(1.0)} className="mt-8">
            <AltBolum
              analizKimligi={sonuc.id}
              sonuc={sonuc}
              motor={motor}
              renkBul={renkBul}
              aktifIndeks={aktifIndeks}
              onSonucGuncelle={onSonucGuncelle}
              onPencereDinle={(bas, bit) => {
                if (!motor) return;
                setDinlenenKod(null);
                void motor.parcayiCal(bas, bit);
              }}
            />
          </motion.div>
        </>
      )}
    </motion.main>
  );
}
