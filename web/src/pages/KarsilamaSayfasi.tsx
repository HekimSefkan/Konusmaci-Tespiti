import {
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  ChevronDown,
  FileAudio,
  FileText,
  Link2,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import {
  ApiIstemciHatasi,
  analizBaslat,
  ornekleriGetir,
} from "@/api/istemci";
import type { DalgaVerisi, Ornek } from "@/api/sozlesme";
import { GirisDalgaSahnesi } from "@/components/studyo/GirisDalgaSahnesi";
import { SayarakSayi } from "@/components/studyo/SayarakSayi";
import { SesDalgaTuvali } from "@/components/studyo/SesDalgaTuvali";
import { SesOnizlemeOynatici } from "@/components/studyo/SesOnizlemeOynatici";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { boyutBicimle, sureBicimle } from "@/lib/sure";
import { dosyadanDalgaCikar, yedekDalgaUret } from "@/lib/sesDalga";
import { cn } from "@/lib/utils";

/** Yüklenen dosya (`dosya`) ya da sunucudaki örnek kayıt (`ornekKimlik`); ikisinden biri vardır. */
interface SeciliSesDurumu {
  dosya?: File;
  ornekKimlik?: string;
  ad: string;
  dalga: DalgaVerisi;
  sureSn: number;
}

export function KarsilamaSayfasi() {
  const navigate = useNavigate();
  const azaltilmis = useAzaltilmisHareket();
  const dosyaGirdiRef = useRef<HTMLInputElement | null>(null);
  const rttmGirdiRef = useRef<HTMLInputElement | null>(null);

  const [surukleniyor, setSurukleniyor] = useState(false);
  const [seciliSes, setSeciliSes] = useState<SeciliSesDurumu | null>(null);
  const [dalgaHazirlaniyor, setDalgaHazirlaniyor] = useState(false);

  const [ayarlarAcik, setAyarlarAcik] = useState(false);
  const [orneklerAcik, setOrneklerAcik] = useState(false);
  const [baglantiAcik, setBaglantiAcik] = useState(false);
  const [baglantiMetni, setBaglantiMetni] = useState("");
  const [konusmaciSayisi, setKonusmaciSayisi] = useState("");
  const [hassasiyet, setHassasiyet] = useState("0.62");
  const [otomatikHassasiyet, setOtomatikHassasiyet] = useState(true);
  const [referansRttm, setReferansRttm] = useState<File | null>(null);

  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [hataMesaji, setHataMesaji] = useState<string | null>(null);

  const ornekSorgu = useQuery({
    queryKey: ["ornekler"],
    queryFn: ornekleriGetir,
    staleTime: 60_000,
    retry: 1,
  });

  const dosyaIsle = useCallback(async (dosya: File) => {
    setHataMesaji(null);
    setDalgaHazirlaniyor(true);
    try {
      const sonuc = await dosyadanDalgaCikar(dosya);
      setSeciliSes({
        dosya,
        ad: dosya.name,
        dalga: sonuc.dalga,
        sureSn: sonuc.sureSn,
      });
    } finally {
      setDalgaHazirlaniyor(false);
    }
  }, []);

  const ornekSec = useCallback((ornek: Ornek) => {
    setHataMesaji(null);
    // Örnek kayıt sunucuda durur; tarayıcıda yalnızca temsilî bir dalga çizilir.
    const yedek = yedekDalgaUret(ornek.ad, 0, ornek.sure_sn);
    setSeciliSes({
      ornekKimlik: ornek.kimlik,
      ad: ornek.ad,
      dalga: yedek.dalga,
      sureSn: ornek.sure_sn,
    });
    setOrneklerAcik(false);
  }, []);

  const suruklemeBirak = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setSurukleniyor(false);
    const dosya = e.dataTransfer.files?.[0];
    if (dosya) {
      void dosyaIsle(dosya);
    }
  };

  const dosyaSecildi = (e: ChangeEvent<HTMLInputElement>) => {
    const dosya = e.target.files?.[0];
    if (dosya) {
      void dosyaIsle(dosya);
    }
    e.target.value = "";
  };

  const rttmSecildi = (e: ChangeEvent<HTMLInputElement>) => {
    const dosya = e.target.files?.[0] ?? null;
    setReferansRttm(dosya);
  };

  const analizEt = async () => {
    const sesBaglantisi = seciliSes ? "" : baglantiMetni.trim();
    if ((!seciliSes && !sesBaglantisi) || gonderiliyor) {
      if (!seciliSes && !sesBaglantisi) {
        setHataMesaji("Lütfen analiz etmek için bir ses bağlantısı girin.");
      }
      return;
    }
    setGonderiliyor(true);
    setHataMesaji(null);

    const kSayisi = konusmaciSayisi.trim()
      ? Number(konusmaciSayisi.trim())
      : null;
    const esikDegeri = !otomatikHassasiyet ? Number(hassasiyet) : null;

    try {
      const yanit = await analizBaslat({
        dosya: seciliSes?.dosya ?? null,
        ornek_kimlik: seciliSes?.dosya ? null : seciliSes?.ornekKimlik,
        baglanti: sesBaglantisi || null,
        konusmaci_sayisi: kSayisi,
        esik: esikDegeri,
        referans: referansRttm,
      });

      navigate(`/analiz/${encodeURIComponent(yanit.id)}/ilerleme`, {
        state: {
          dosyaAdi: seciliSes?.ad ?? "Bağlantıdaki ses",
          sureSn: seciliSes?.sureSn,
          dalga: seciliSes?.dalga,
          baslangicSira: yanit.sira,
          sesDosyasi: seciliSes?.dosya ?? null,
        },
      });
    } catch (hata) {
      if (hata instanceof ApiIstemciHatasi) {
        setHataMesaji(hata.message);
      } else {
        setHataMesaji("Analiz başlatılamadı. Lütfen yeniden deneyin.");
      }
      setGonderiliyor(false);
    }
  };

  return (
    <main className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      {/* İmza giriş animasyonu: tek gri ses dalgası renkli konuşmacı şeritlerine ayrılır */}
      <div
        aria-hidden="true"
        className="pointer-events-none mx-auto mb-4 h-28 w-full max-w-4xl overflow-hidden sm:h-36"
        style={{
          maskImage:
            "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)",
        }}
      >
        <GirisDalgaSahnesi />
      </div>

      {/* Karşılama başlığı */}
      <motion.section
        initial={azaltilmis ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="mx-auto max-w-3xl text-center"
      >
        <Badge variant="accent" className="mb-4">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Silero VAD · ECAPA-TDNN · AHC</span>
        </Badge>
        <h1 className="text-3xl font-bold tracking-[-0.03em] text-[var(--studio-fg)] sm:text-5xl sm:leading-[1.08]">
          Kim, ne zaman konuştu?
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[var(--studio-fg-muted)] sm:text-base">
          Ses kaydınızı bırakın; konuşma bölgelerini saniyeler içinde çıkaralım,
          ses izlerini ayrıştıralım ve her konuşmacıyı tutarlı renkle işaretleyelim.
        </p>
      </motion.section>

      {/* Merkez sürükle-bırak alanı */}
      <motion.section
        initial={azaltilmis ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 240, damping: 24, delay: azaltilmis ? 0 : 0.08 }}
        className="mx-auto mt-8 max-w-3xl"
      >
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setSurukleniyor(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!surukleniyor) setSurukleniyor(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            if (e.currentTarget === e.target) setSurukleniyor(false);
          }}
          onDrop={suruklemeBirak}
          data-testid="birakma-alani"
          className={cn(
            "glass-card relative rounded-3xl p-5 transition-[transform,border-color,box-shadow] duration-200 sm:p-8",
            surukleniyor &&
              "scale-[1.015] border-[var(--studio-accent)] ring-2 ring-[var(--studio-accent)]/45 shadow-[0_0_48px_rgba(56,189,248,0.22)]"
          )}
        >
          <input
            ref={dosyaGirdiRef}
            type="file"
            accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a"
            onChange={dosyaSecildi}
            className="sr-only"
            data-testid="ses-dosya-girdi"
            aria-label="Ses dosyası seç"
          />

          {!seciliSes ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--studio-border-strong)]/60 bg-[var(--studio-bg-elevated)]/35 px-4 py-10 text-center sm:py-14">
              <motion.div
                animate={
                  surukleniyor && !azaltilmis
                    ? { scale: 1.12, y: -4 }
                    : { scale: 1, y: 0 }
                }
                transition={{ type: "spring", stiffness: 320, damping: 22 }}
                className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--studio-accent)]/35 bg-[var(--studio-accent)]/12 text-[var(--studio-accent)]"
              >
                <Upload className="h-6 w-6" />
              </motion.div>

              <p className="text-base font-semibold text-[var(--studio-fg)] sm:text-lg">
                {surukleniyor
                  ? "Bırakın, dalga hemen çizilsin"
                  : "Ses dosyasını buraya sürükleyip bırakın"}
              </p>
              <p className="mt-1.5 text-xs text-[var(--studio-fg-muted)] sm:text-sm">
                WAV, MP3, FLAC veya M4A · Sunucuya gitmeden tarayıcıda anında önizlenir
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => dosyaGirdiRef.current?.click()}
                  disabled={dalgaHazirlaniyor}
                  data-testid="dosya-sec-dugmesi"
                >
                  <FileAudio className="h-4 w-4" />
                  <span>
                    {dalgaHazirlaniyor ? "Dalga hazırlanıyor..." : "Dosya seç"}
                  </span>
                </Button>

                <button
                  type="button"
                  onClick={() => setOrneklerAcik((o) => !o)}
                  data-testid="ornek-kayit-baglantisi"
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[var(--studio-accent)] underline-offset-4 hover:underline"
                >
                  Örnek kayıtla dene
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBaglantiAcik((acik) => !acik);
                    setOrneklerAcik(false);
                    setHataMesaji(null);
                  }}
                  data-testid="baglantidan-ekle-dugmesi"
                  className="rounded-xl px-3 py-2 text-sm font-medium text-[var(--studio-accent)] underline-offset-4 hover:underline"
                >
                  <Link2 className="mr-1 inline h-4 w-4 align-[-3px]" />
                  Bağlantıdan ekle
                </button>
              </div>
              {baglantiAcik && (
                <div className="mt-5 w-full max-w-xl space-y-3 border-t border-[var(--studio-border)] pt-4 text-left">
                  <label
                    htmlFor="ses-baglantisi"
                    className="block text-sm font-semibold text-[var(--studio-fg)]"
                  >
                    Ses dosyası bağlantısı
                  </label>
                  <Input
                    id="ses-baglantisi"
                    type="url"
                    value={baglantiMetni}
                    onChange={(e) => {
                      setBaglantiMetni(e.target.value);
                      setHataMesaji(null);
                    }}
                    placeholder="https://…"
                    aria-label="Ses dosyası bağlantısı"
                    data-testid="ses-baglantisi-girdisi"
                    autoComplete="url"
                  />
                  <p className="text-xs leading-relaxed text-[var(--studio-fg-muted)]">
                    Google Drive kullanıyorsanız dosya “Bağlantıya sahip olan herkes” ile paylaşılmalı.
                    Diğer bağlantılar doğrudan HTTPS ses dosyasına işaret etmelidir.
                  </p>
                  <Button
                    type="button"
                    onClick={() => void analizEt()}
                    disabled={gonderiliyor}
                    data-testid="baglanti-analiz-dugmesi"
                  >
                    {gonderiliyor ? "Bağlantı alınıyor..." : "Bağlantıyı analiz et"}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Dosya özet çubuğu */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--studio-accent)]/35 bg-[var(--studio-accent)]/12 text-[var(--studio-accent)]">
                    <FileAudio className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p
                      data-testid="secili-dosya-adi"
                      className="truncate text-sm font-semibold text-[var(--studio-fg)] sm:text-base"
                    >
                      {seciliSes.ad}
                    </p>
                    <p className="flex items-center gap-2 text-xs text-[var(--studio-fg-muted)] font-mono-tabular">
                      <span data-testid="secili-dosya-suresi">
                        Süre: {sureBicimle(seciliSes.sureSn)} (
                        <SayarakSayi
                          deger={Math.round(seciliSes.sureSn)}
                          sonEk=" sn"
                          sureMs={380}
                        />
                        )
                      </span>
                      <span>·</span>
                      <span>
                        {seciliSes.dosya
                          ? boyutBicimle(seciliSes.dosya.size)
                          : "Örnek kayıt"}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => dosyaGirdiRef.current?.click()}
                  >
                    Değiştir
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Seçili dosyayı kaldır"
                    onClick={() => setSeciliSes(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Sunucuyu beklemeden tarayıcıda anlık çizilen ses dalgası */}
              <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/65 p-3">
                <SesDalgaTuvali
                  dalga={seciliSes.dalga}
                  sureSn={seciliSes.sureSn}
                  yukseklik={124}
                  etiket={`${seciliSes.ad} ses dalgası`}
                />
              </div>

              {/* İsteğe bağlı kullanıcı kontrolünde ses oynatma (otomatik çalmaz) */}
              {seciliSes.dosya ? (
                <SesOnizlemeOynatici
                  dosya={seciliSes.dosya}
                  varsayilanSureSn={seciliSes.sureSn}
                />
              ) : (
                <p
                  data-testid="ornek-onizleme-notu"
                  className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/55 px-3 py-2 text-xs text-[var(--studio-fg-muted)]"
                >
                  Örnek kayıt sunucudan okunur; yukarıdaki dalga temsilîdir. Gerçek dalga
                  ve çalma, analiz bitince sonuç ekranında açılır.
                </p>
              )}

              {/* Ana eylem ve örnek kayıt geçişi */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setOrneklerAcik((o) => !o)}
                  data-testid="ornek-kayit-baglantisi"
                  className="text-xs font-medium text-[var(--studio-accent)] underline-offset-4 hover:underline sm:text-sm"
                >
                  Başka örnek kayıtla dene
                </button>

                <Button
                  type="button"
                  size="lg"
                  onClick={analizEt}
                  disabled={gonderiliyor}
                  data-testid="analiz-et-dugmesi"
                >
                  <span>
                    {gonderiliyor ? "Gönderiliyor..." : "Analiz et"}
                  </span>
                </Button>
              </div>
            </div>
          )}

          {/* Örnek kayıtlar çekmecesi */}
          <AnimatePresence initial={false}>
            {orneklerAcik && (
              <motion.div
                initial={azaltilmis ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={azaltilmis ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden"
              >
                <div className="mt-5 border-t border-[var(--studio-border)] pt-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--studio-fg-muted)]">
                    Örnek Kayıt Seçin
                  </p>
                  {ornekSorgu.isLoading && (
                    <p className="text-xs text-[var(--studio-fg-muted)]">
                      Örnek kayıtlar yükleniyor...
                    </p>
                  )}
                  {ornekSorgu.isError && (
                    <p role="alert" className="text-xs text-[var(--studio-danger)]">
                      Örnek kayıtlar alınamadı. Yine de kendi ses dosyanızı yükleyebilirsiniz.
                    </p>
                  )}
                  {ornekSorgu.data && ornekSorgu.data.length === 0 && (
                    <p
                      data-testid="ornek-bos"
                      className="text-xs text-[var(--studio-fg-muted)]"
                    >
                      Bu sunucuda örnek kayıt tanımlı değil.
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(ornekSorgu.data ?? []).map((ornek) => (
                      <button
                        key={ornek.kimlik}
                        type="button"
                        onClick={() => ornekSec(ornek)}
                        data-testid={`ornek-${ornek.kimlik}`}
                        className="flex flex-col items-start rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/65 p-3 text-left transition-colors hover:border-[var(--studio-border-strong)]"
                      >
                        <span className="w-full truncate text-sm font-semibold text-[var(--studio-fg)]">
                          {ornek.ad}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--studio-fg-muted)]">
                          <span className="font-mono-tabular">
                            {sureBicimle(ornek.sure_sn)}
                          </span>
                          {ornek.referansli && (
                            <Badge variant="success">Referanslı</Badge>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Katlanmış isteğe bağlı ayarlar */}
          <Collapsible
            open={ayarlarAcik}
            onOpenChange={setAyarlarAcik}
            className="mt-5 border-t border-[var(--studio-border)] pt-4"
          >
            <CollapsibleTrigger asChild>
              <button
                type="button"
                data-testid="istege-bagli-ayarlar-tetik"
                className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-sm font-medium text-[var(--studio-fg-muted)] transition-colors hover:text-[var(--studio-fg)]"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[var(--studio-accent)]" />
                  <span>İsteğe bağlı ayarlar</span>
                </span>
                <span className="flex items-center gap-2 text-xs">
                  <span>
                    {konusmaciSayisi
                      ? `${konusmaciSayisi} konuşmacı`
                      : "Otomatik"}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 transition-transform duration-200",
                      ayarlarAcik && "rotate-180"
                    )}
                  />
                </span>
              </button>
            </CollapsibleTrigger>

            <CollapsibleContent className="pt-4">
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/50 p-4 sm:grid-cols-3">
                {/* 1. Konuşmacı sayısı */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="ayar-konusmaci-sayisi"
                    className="block text-xs font-semibold text-[var(--studio-fg)]"
                  >
                    Konuşmacı sayısı
                  </label>
                  <Input
                    id="ayar-konusmaci-sayisi"
                    type="number"
                    min={1}
                    max={20}
                    placeholder="Otomatik"
                    value={konusmaciSayisi}
                    onChange={(e) => setKonusmaciSayisi(e.target.value)}
                  />
                  <p className="text-[11px] leading-snug text-[var(--studio-fg-muted)]">
                    Boş bırakılırsa konuşmacı sayısı ses benzerliğinden otomatik bulunur.
                  </p>
                </div>

                {/* 2. Hassasiyet */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="ayar-hassasiyet"
                      className="text-xs font-semibold text-[var(--studio-fg)]"
                    >
                      Hassasiyet (eşik)
                    </label>
                    <button
                      type="button"
                      onClick={() => setOtomatikHassasiyet((v) => !v)}
                      className="text-[11px] font-medium text-[var(--studio-accent)] hover:underline"
                    >
                      {otomatikHassasiyet ? "Elle ayarla" : "Otomatik"}
                    </button>
                  </div>
                  <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 px-3">
                    <input
                      id="ayar-hassasiyet"
                      type="range"
                      min={0.3}
                      max={0.9}
                      step={0.02}
                      disabled={otomatikHassasiyet}
                      value={hassasiyet}
                      onChange={(e) => setHassasiyet(e.target.value)}
                      className="w-full accent-[var(--studio-accent)] disabled:opacity-45"
                    />
                    <span className="w-10 text-right text-xs font-mono-tabular text-[var(--studio-fg)]">
                      {otomatikHassasiyet ? "Oto" : hassasiyet}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--studio-fg-muted)]">
                    Düşük değer konuşmacıları daha ince ayırır; yüksek değer birleştirir.
                  </p>
                </div>

                {/* 3. Referans RTTM */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="ayar-referans-rttm"
                    className="block text-xs font-semibold text-[var(--studio-fg)]"
                  >
                    Referans RTTM
                  </label>
                  <input
                    ref={rttmGirdiRef}
                    id="ayar-referans-rttm"
                    type="file"
                    accept=".rttm,text/plain"
                    onChange={rttmSecildi}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => rttmGirdiRef.current?.click()}
                    className="flex h-11 w-full items-center gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 px-3 text-left text-xs text-[var(--studio-fg-muted)] transition-colors hover:border-[var(--studio-border-strong)]"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
                    <span className="truncate">
                      {referansRttm ? referansRttm.name : "İsteğe bağlı .rttm seç"}
                    </span>
                  </button>
                  <p className="text-[11px] leading-snug text-[var(--studio-fg-muted)]">
                    Doğruluk metriklerini (DER, JER, değişim F1) hesaplamak için eklenir.
                  </p>
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>

          {hataMesaji && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[var(--studio-danger)]/40 bg-[var(--studio-danger)]/10 px-4 py-3 text-sm text-[var(--studio-danger)]"
            >
              {hataMesaji}
            </div>
          )}
        </div>
      </motion.section>
    </main>
  );
}
