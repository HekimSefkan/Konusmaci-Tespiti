import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Cpu,
  Hourglass,
  RotateCcw,
} from "lucide-react";
import { motion } from "motion/react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ApiIstemciHatasi,
  analizOlaylarUrl,
  analizSonucuGetir,
  olayKaynagiAc,
  oturumuYenidenDene,
} from "@/api/istemci";
import type {
  DalgaVerisi,
  IslemAsamaAdi,
  SseAsamaOlayi,
  SseHataOlayi,
  SseSiraOlayi,
  SseTamamOlayi,
} from "@/api/sozlesme";
import {
  IslemHatti,
  type DugumDurumu,
  type IslemHattiDurumu,
} from "@/components/studyo/IslemHatti";
import { SayarakSayi } from "@/components/studyo/SayarakSayi";
import { SesDalgaTuvali } from "@/components/studyo/SesDalgaTuvali";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { sureBicimle } from "@/lib/sure";
import { yedekDalgaUret } from "@/lib/sesDalga";

interface KonumDurumu {
  dosyaAdi?: string;
  sureSn?: number;
  dalga?: DalgaVerisi;
  baslangicSira?: number;
  sesDosyasi?: File;
}

const BOS_HAT_DURUMU: IslemHattiDurumu = {
  okuma: "bekliyor",
  vad: "bekliyor",
  oznitelik: "bekliyor",
  kumeleme: "bekliyor",
  oznitelikYuzde: 0,
  kumelemeYuzde: 0,
  aktifAsama: null,
};

/** [hazirlik: yalnızca modeller hazır değilken] → okuma → vad → oznitelik → kumeleme */
const ASAMA_SIRASI: readonly ("okuma" | "vad" | "oznitelik" | "kumeleme")[] = [
  "okuma",
  "vad",
  "oznitelik",
  "kumeleme",
];

function hatDurumuGuncelle(
  onceki: IslemHattiDurumu,
  ad: IslemAsamaAdi,
  oran: number
): IslemHattiDurumu {
  if (ad === "hazirlik") {
    return { ...onceki, aktifAsama: "hazirlik" };
  }

  const hedefIndeks = ASAMA_SIRASI.indexOf(ad);
  const yeni = { ...onceki, aktifAsama: ad };

  ASAMA_SIRASI.forEach((anahtar, idx) => {
    let durum: DugumDurumu = onceki[anahtar];
    if (idx < hedefIndeks) {
      durum = "tamam";
    } else if (idx === hedefIndeks) {
      durum = oran >= 1 ? "tamam" : "aktif";
    }
    yeni[anahtar] = durum;
  });

  if (ad === "oznitelik") {
    yeni.oznitelikYuzde = Math.max(
      onceki.oznitelikYuzde,
      Math.min(100, Math.round(oran * 100))
    );
  } else if (hedefIndeks > 2) {
    yeni.oznitelikYuzde = 100;
  }

  if (ad === "kumeleme") {
    // 0–0,9: kümeleme; 0,9–1,0: "Sonuç hazırlanıyor" (aynı aşamada bildirilir)
    yeni.kumelemeYuzde = Math.max(
      onceki.kumelemeYuzde,
      Math.min(100, Math.round(oran * 100))
    );
  }

  return yeni;
}

export function IlerlemeSayfasi() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const azaltilmis = useAzaltilmisHareket();
  const konumState = (location.state as KonumDurumu | null) ?? null;

  const yedekDalga = useMemo(
    () => yedekDalgaUret(konumState?.dosyaAdi || id || "kayit.wav", 120_000, 90),
    [konumState?.dosyaAdi, id]
  );

  const dalga = konumState?.dalga ?? yedekDalga.dalga;
  const sureSn = konumState?.sureSn ?? yedekDalga.sureSn;
  const dosyaAdi = konumState?.dosyaAdi ?? `Analiz #${id}`;

  const [siraKonumu, setSiraKonumu] = useState<number | null>(
    konumState?.baslangicSira && konumState.baslangicSira > 0
      ? konumState.baslangicSira
      : null
  );
  const [hazirlikMetni, setHazirlikMetni] = useState<string | null>(null);
  const [durumMetni, setDurumMetni] = useState("İşlem sırasına alındı...");
  const [vadBolgeleri, setVadBolgeleri] = useState<Array<[number, number]>>([]);
  const [hataMesaji, setHataMesaji] = useState<string | null>(null);
  const [baglantiDenemesi, setBaglantiDenemesi] = useState(0);

  const [hatDurumu, setHatDurumu] = useState<IslemHattiDurumu>(BOS_HAT_DURUMU);
  const [cikiyor, setCikiyor] = useState(false);

  useEffect(() => {
    if (!id) return;

    let tamamlandi = false;
    let iptalEdildi = false;
    const kaynak = olayKaynagiAc(analizOlaylarUrl(id));

    kaynak.addEventListener("sira", (olay) => {
      try {
        const veri = JSON.parse((olay as MessageEvent).data) as SseSiraOlayi;
        // konum = önümüzdeki iş sayısı; 0 ise iş başlamıştır
        setSiraKonumu(veri.konum > 0 ? veri.konum : null);
        setDurumMetni(
          veri.konum > 0 ? `Sıradaki konum: ${veri.konum}` : "Analiz başlıyor..."
        );
      } catch {
        // yoksay
      }
    });

    kaynak.addEventListener("asama", (olay) => {
      try {
        const veri = JSON.parse((olay as MessageEvent).data) as SseAsamaOlayi;
        setSiraKonumu(null);
        if (veri.ad === "hazirlik") {
          // Yalnızca modeller hazır değilken ve işin en başında gelir
          setHazirlikMetni(veri.metin || "Modeller hazırlanıyor");
        } else {
          setHazirlikMetni(null);
        }
        setDurumMetni(veri.metin);
        setHatDurumu((onceki) => hatDurumuGuncelle(onceki, veri.ad, veri.oran));

        if (veri.vad_bolgeleri && veri.vad_bolgeleri.length > 0) {
          setVadBolgeleri(veri.vad_bolgeleri);
        } else if (veri.ad === "vad" && veri.oran >= 1) {
          // Sunucu vad_bolgeleri göndermediyse geçici konuşma bölgeleri türet
          setVadBolgeleri([
            [sureSn * 0.04, sureSn * 0.28],
            [sureSn * 0.34, sureSn * 0.62],
            [sureSn * 0.68, sureSn * 0.94],
          ]);
        }
      } catch {
        // yoksay
      }
    });

    kaynak.addEventListener("tamam", (olay) => {
      tamamlandi = true;
      let hedefId = id;
      try {
        const veri = JSON.parse((olay as MessageEvent).data) as SseTamamOlayi;
        if (veri.id) hedefId = veri.id;
      } catch {
        // varsayılan id
      }
      setHatDurumu({
        okuma: "tamam",
        vad: "tamam",
        oznitelik: "tamam",
        kumeleme: "tamam",
        oznitelikYuzde: 100,
        kumelemeYuzde: 100,
        aktifAsama: "kumeleme",
      });
      setDurumMetni("Analiz tamamlandı, sonuçlara geçiliyor...");
      kaynak.close();
      // Önce kartlar yumuşakça silinir, sonra sonuç sahnesi açılır
      window.setTimeout(() => setCikiyor(true), azaltilmis ? 0 : 420);
      window.setTimeout(() => {
        navigate(`/analiz/${encodeURIComponent(hedefId)}`, {
          replace: true,
          state: {
            ilerlemedenGeldi: true,
            sesDosyasi: konumState?.sesDosyasi,
          },
        });
      }, azaltilmis ? 80 : 900);
    });

    kaynak.addEventListener("hata", (olay) => {
      tamamlandi = true;
      let mesaj = "Analiz sırasında beklenmeyen bir hata oluştu.";
      try {
        const veri = JSON.parse((olay as MessageEvent).data) as SseHataOlayi;
        if (veri.mesaj) mesaj = veri.mesaj;
      } catch {
        // varsayılan mesaj
      }
      setHataMesaji(mesaj);
      kaynak.close();
    });

    kaynak.onerror = () => {
      if (tamamlandi) return;
      kaynak.close();
      // Kesinti oturumun bitmesinden olabilir: öyleyse kilit ekranına dönülür
      oturumuYenidenDene();
      const kesintiMesaji =
        "Sunucu olay akışı kesildi. Bağlantınızı veya sunucu durumunu kontrol edin.";
      // Sonuç zaten hazırsa (bitiş olayı kaçmış olabilir) doğrudan sonuca geç; kayıt yoksa nedenini söyle
      void analizSonucuGetir(id)
        .then(() => {
          if (iptalEdildi) return;
          tamamlandi = true;
          navigate(`/analiz/${encodeURIComponent(id)}`, {
            replace: true,
            state: { sesDosyasi: konumState?.sesDosyasi },
          });
        })
        .catch((hata: unknown) => {
          if (iptalEdildi) return;
          tamamlandi = true;
          setHataMesaji(
            hata instanceof ApiIstemciHatasi && hata.kod === "BULUNAMADI"
              ? "Bu analiz bulunamadı. Sunucu yeniden başlatılmış ya da kayıt süresi dolmuş olabilir; lütfen kaydı yeniden yükleyin."
              : kesintiMesaji
          );
        });
    };

    return () => {
      iptalEdildi = true;
      kaynak.close();
    };
  }, [azaltilmis, baglantiDenemesi, id, konumState?.sesDosyasi, navigate, sureSn]);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <motion.div
        initial={azaltilmis ? false : { opacity: 0, y: 12 }}
        animate={
          cikiyor
            ? { opacity: 0, y: -18, scale: 0.985 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={
          cikiyor
            ? { duration: azaltilmis ? 0 : 0.42, ease: [0.4, 0, 0.2, 1] }
            : { type: "spring", stiffness: 260, damping: 24 }
        }
        data-testid="ilerleme-sahnesi"
        className="space-y-6"
      >
        {/* Üst bilgi */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-accent)]">
              Canlı Analiz İlerlemesi
            </p>
            <h1 className="mt-1 truncate text-2xl font-bold tracking-[-0.03em] text-[var(--studio-fg)] sm:text-3xl">
              {dosyaAdi}
            </h1>
            <p className="mt-1 text-sm text-[var(--studio-fg-muted)] font-mono-tabular">
              Süre: {sureBicimle(sureSn)} · Kimlik: {id}
            </p>
          </div>

          <Button asChild variant="outline" size="sm">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
              <span>Yeni kayıt</span>
            </Link>
          </Button>
        </div>

        {/* Sıra veya model hazırlığı bildirimleri */}
        {!hataMesaji && siraKonumu !== null && (
          <div
            data-testid="sira-bildirimi"
            className="glass-card flex items-center gap-3 rounded-2xl border-[var(--studio-warn)]/40 bg-[var(--studio-warn)]/10 px-4 py-3 text-sm"
          >
            <Hourglass className="h-4 w-4 shrink-0 text-[var(--studio-warn)]" />
            <span>
              Kayıt analiz sırasında bekliyor. Sıradaki konumunuz:{" "}
              <strong className="font-mono-tabular">
                <SayarakSayi deger={siraKonumu} />
              </strong>
            </span>
          </div>
        )}

        {!hataMesaji && hazirlikMetni && (
          <div
            data-testid="model-hazirlik-bildirimi"
            className="glass-card flex items-center gap-3 rounded-2xl border-[var(--studio-accent)]/40 bg-[var(--studio-accent)]/10 px-4 py-3 text-sm"
          >
            <Cpu className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
            <span>{hazirlikMetni}</span>
          </div>
        )}

        {/* Hata kartı veya işlem hattı */}
        {hataMesaji ? (
          <Card
            role="alert"
            data-testid="ilerleme-hata-karti"
            className="border-[var(--studio-danger)]/45"
          >
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--studio-danger)]/15 text-[var(--studio-danger)]">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle className="text-lg">Analiz tamamlanamadı</CardTitle>
                  <p className="mt-0.5 text-sm text-[var(--studio-fg-muted)]">
                    {hataMesaji}
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/60 p-4 text-xs leading-relaxed text-[var(--studio-fg-muted)] sm:text-sm">
                <p className="font-semibold text-[var(--studio-fg)]">
                  Önerilen adımlar:
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Dosyanın bozuk olmadığını ve geçerli ses (WAV, MP3, FLAC) içerdiğini doğrulayın.</li>
                  <li>Çok sessiz veya yalnızca gürültü içeren kayıtlarda konuşma bölgesi bulunamayabilir.</li>
                  <li>İsterseniz isteğe bağlı ayarlardaki hassasiyet değerini sıfırlayıp tekrar deneyin.</li>
                </ul>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  onClick={() => {
                    setHataMesaji(null);
                    setVadBolgeleri([]);
                    setHatDurumu(BOS_HAT_DURUMU);
                    setBaglantiDenemesi((n) => n + 1);
                  }}
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Tekrar dene</span>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/">Yeni kayıt yükle</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* 4 düğümlü işlem hattı */}
            <IslemHatti durum={hatDurumu} />

            {/* Canlı durum ve konuşma bölgelerinin belirdiği dalga tuvali */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="text-base">
                    Ses Dalgası ve Konuşma Bölgeleri
                  </CardTitle>
                  <p
                    data-testid="canli-durum-metni"
                    className="mt-0.5 text-xs text-[var(--studio-fg-muted)] sm:text-sm"
                  >
                    {durumMetni}
                  </p>
                </div>

                {vadBolgeleri.length > 0 ? (
                  <Badge variant="success" data-testid="vad-rozeti">
                    <SayarakSayi deger={vadBolgeleri.length} /> konuşma bölgesi bulundu
                  </Badge>
                ) : (
                  <Badge variant="default">Konuşma bölgeleri bekleniyor</Badge>
                )}
              </CardHeader>

              <CardContent>
                <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/65 p-3">
                  <SesDalgaTuvali
                    dalga={dalga}
                    sureSn={sureSn}
                    vadBolgeleri={vadBolgeleri}
                    yukseklik={152}
                    etiket="Canlı analiz ses dalgası ve konuşma bölgeleri"
                  />
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </motion.div>
    </main>
  );
}
