import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { motion } from "motion/react";
import type { GommeNoktasi, Segment, Sonuc } from "@/api/sozlesme";
import { Button } from "@/components/ui/button";
import { useTema } from "@/context/TemaContext";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { konusmaciRengiAl } from "@/lib/renkler";

interface TeknikGorunumProps {
  sonuc: Sonuc;
  onPencereDinle: (bas: number, bit: number) => void;
}

const KART =
  "rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/55 p-4 sm:p-5";
const BASLIK = "text-base font-semibold text-[var(--studio-fg)]";
const SOZLUK =
  "mt-2 text-sm leading-relaxed text-[var(--studio-fg-muted)]";

export function TeknikGorunum({ sonuc, onPencereDinle }: TeknikGorunumProps) {
  const [kopyalandi, setKopyalandi] = useState(false);
  const azaltilmis = useAzaltilmisHareket();
  const { tema } = useTema();
  const { teknik } = sonuc;
  const metrikler = teknik.metrikler;
  const referansSuresi = Math.max(
    0.001,
    (teknik.referans ?? []).reduce(
      (toplam, segment) => toplam + Math.max(0, segment.bit - segment.bas),
      0
    )
  );
  const hataYuzdesi = metrikler
    ? ((metrikler.kacirilan + metrikler.yanlis_alarm + metrikler.karisiklik) /
        referansSuresi) *
      100
    : 0;
  const hataBilesenleri = metrikler
    ? ([
        ["Kaçırılan", metrikler.kacirilan, "bg-sky-500"],
        ["Yanlış alarm", metrikler.yanlis_alarm, "bg-amber-500"],
        ["Karışıklık", metrikler.karisiklik, "bg-rose-500"],
      ] as const)
    : [];
  const haritaXAraligi = Math.max(
    0.1,
    ...teknik.gomme_haritasi.map((nokta) => Math.abs(nokta.x))
  );
  const haritaYAraligi = Math.max(
    0.1,
    ...teknik.gomme_haritasi.map((nokta) => Math.abs(nokta.y))
  );

  const rttmKopyala = async () => {
    try {
      await navigator.clipboard.writeText(teknik.rttm);
      setKopyalandi(true);
      window.setTimeout(() => setKopyalandi(false), 1800);
    } catch {
      setKopyalandi(false);
    }
  };

  return (
    <div className="space-y-4 pt-4" data-testid="teknik-gorunum">
      <section className={KART} aria-labelledby="gomme-baslik">
        <h2 id="gomme-baslik" className={BASLIK}>
          Aynı kişinin ses izleri bir arada toplanıyor
        </h2>
        <p className={SOZLUK}>
          Ses izi, bir ses parçasını konuşmacıyı ayırt etmeye yarayan sayısal bir özettir.
        </p>
        {teknik.gomme_haritasi.length ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-[var(--studio-border)] bg-[var(--studio-bg)]/55">
            <svg
              viewBox="0 0 600 320"
              role="group"
              aria-label="Konuşmacı renklerine göre ses izi noktaları"
              className="h-auto w-full"
            >
              <line x1="30" x2="570" y1="160" y2="160" stroke="var(--studio-border)" />
              <line x1="300" x2="300" y1="20" y2="300" stroke="var(--studio-border)" />
              {teknik.gomme_haritasi.slice(0, 180).map((nokta, indeks) => (
                <HaritaNoktasi
                  key={`${nokta.kod}-${nokta.bas}-${indeks}`}
                  nokta={nokta}
                  indeks={indeks}
                  renk={konusmaciRengiAl(nokta.kod, tema)}
                  azaltilmis={azaltilmis}
                  xAraligi={haritaXAraligi}
                  yAraligi={haritaYAraligi}
                  onClick={() => onPencereDinle(nokta.bas, nokta.bit)}
                />
              ))}
            </svg>
          </div>
        ) : (
          <BosDurum>Bu sonuçta çizilecek ses izi noktası yok.</BosDurum>
        )}
        <p className="mt-2 text-xs text-[var(--studio-fg-subtle)]">
          Bir noktayı seçerek o ses penceresini dinle.
        </p>
      </section>

      <section className={KART} aria-labelledby="dogruluk-baslik">
        <h2 id="dogruluk-baslik" className={BASLIK}>
          {teknik.metrikler ? "Ölçümler sonucun doğruluğunu gösteriyor" : "Doğruluğu referansla ölç"}
        </h2>
        <p className={SOZLUK}>
          DER ve JER küçüldükçe sonuç referansa yaklaşır; değişim F1 büyüdükçe geçişler daha iyi bulunur.
        </p>
        {metrikler ? (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <MetrikKart ad="DER" deger={metrikler.der} yon="Düşük daha iyi" />
              <MetrikKart ad="JER" deger={metrikler.jer} yon="Düşük daha iyi" />
              <MetrikKart ad="Değişim F1" deger={metrikler.f1} yon="Yüksek daha iyi" />
            </div>
            <div className="mt-4">
              <p className="mb-2 text-sm font-medium">DER bileşenleri</p>
              <p className="mb-2 text-sm text-[var(--studio-fg-muted)]">
                Hatalı süre oranı: %
                {hataYuzdesi.toLocaleString("tr-TR", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </p>
              <div
                className="flex h-5 overflow-hidden rounded-full bg-[var(--studio-success)]"
                role="img"
                aria-label={`Kaçırılan ${metrikler.kacirilan}, yanlış alarm ${metrikler.yanlis_alarm}, karışıklık ${metrikler.karisiklik}`}
              >
                {hataBilesenleri.map(([ad, deger, renk]) => (
                  <span
                    key={String(ad)}
                    data-testid="der-hata-bileseni"
                    title={`${ad}: ${Number(deger).toFixed(2)} sn`}
                    className={String(renk)}
                    style={{
                      width: `${Math.max(0, deger) / referansSuresi * 100}%`,
                      flexShrink: 0,
                    }}
                  />
                ))}
                <span
                  data-testid="der-dogru-sure"
                  aria-label="Doğru"
                  className="shrink-0 bg-[var(--studio-success)]"
                  style={{ width: `${Math.max(0, 100 - hataYuzdesi)}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--studio-fg-muted)]">
                <span>Kaçırılan · {metrikler.kacirilan.toFixed(2)} sn</span>
                <span>Yanlış alarm · {metrikler.yanlis_alarm.toFixed(2)} sn</span>
                <span>Karışıklık · {metrikler.karisiklik.toFixed(2)} sn</span>
              </div>
            </div>
          </>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-[var(--studio-border-strong)] p-4">
            <p className="font-medium">Referans RTTM yükleyerek doğruluğu ölç</p>
            <p className="mt-1 text-sm text-[var(--studio-fg-muted)]">
              Referans RTTM, kimin ne zaman konuştuğunu önceden belirtir.
            </p>
          </div>
        )}
        <ZamanSeritleri sonuc={sonuc} tema={tema} />
      </section>

      <section className={KART} aria-labelledby="benzerlik-baslik">
        <h2 id="benzerlik-baslik" className={BASLIK}>
          Konuşmacıların ses izleri farklılaşıyor
        </h2>
        <p className={SOZLUK}>
          Benzerlik, konuşmacı başına ortalama ses izlerinin ne kadar yakın olduğunu gösterir.
        </p>
        {teknik.benzerlik.kodlar.length ? (
          <div className="mt-4 overflow-x-auto">
            <div
              className="grid min-w-max gap-1"
              style={{ gridTemplateColumns: `5rem repeat(${teknik.benzerlik.kodlar.length}, minmax(3.5rem, 1fr))` }}
              role="grid"
              aria-label="Konuşmacılar arası benzerlik ısı haritası"
            >
              <span />
              {teknik.benzerlik.kodlar.map((kod) => (
                <span key={kod} className="px-1 text-center text-xs">{kod}</span>
              ))}
              {teknik.benzerlik.kodlar.map((kod, satir) => (
                <div key={kod} className="contents" role="row">
                  <span className="self-center text-xs">{kod}</span>
                  {teknik.benzerlik.matris[satir]?.map((deger, sutun) => (
                    <motion.div
                      key={`${kod}-${sutun}`}
                      role="gridcell"
                      aria-label={`${kod} ile ${teknik.benzerlik.kodlar[sutun]}: ${deger.toFixed(2)}`}
                      initial={azaltilmis ? false : { opacity: 0, scale: 0.75 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true }}
                      transition={{
                        delay: azaltilmis ? 0 : (satir * 5 + sutun) * 0.035,
                        duration: azaltilmis ? 0 : 0.25,
                      }}
                      className="flex h-12 items-center justify-center rounded-lg border border-[var(--studio-border)] font-mono-tabular text-sm"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${konusmaciRengiAl(kod, tema)} ${Math.max(8, Math.abs(deger) * 60)}%, var(--studio-bg-elevated))`,
                      }}
                    >
                      {deger.toFixed(2)}
                    </motion.div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <BosDurum>Benzerlik verisi bulunmuyor.</BosDurum>
        )}
      </section>

      <section className={KART} aria-labelledby="sure-baslik">
        <h2 id="sure-baslik" className={BASLIK}>
          Ses özelliklerini çıkarmak en uzun aşama
        </h2>
        <p className={SOZLUK}>
          Süreler bu kayıtta ses okuma, konuşma bulma ve ses izlerini gruplama adımlarını gösterir.
        </p>
        <AsamaGrafik sonuc={sonuc} azaltilmis={azaltilmis} />
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
          <div><dt className="text-[var(--studio-fg-muted)]">Yöntem</dt><dd>{teknik.yontem}</dd></div>
          <div><dt className="text-[var(--studio-fg-muted)]">Eşik</dt><dd>{teknik.esik}</dd></div>
          <div><dt className="text-[var(--studio-fg-muted)]">Cihaz</dt><dd>{teknik.cihaz}</dd></div>
        </dl>
      </section>

      <section className={KART} aria-labelledby="rttm-baslik">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="rttm-baslik" className={BASLIK}>Ham RTTM</h2>
          <Button type="button" size="sm" variant="outline" onClick={rttmKopyala}>
            {kopyalandi ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {kopyalandi ? "Kopyalandı" : "Kopyala"}
          </Button>
        </div>
        <p className={SOZLUK}>
          RTTM, konuşmacıların hangi zamanlarda konuştuğunu satır satır kaydeder.
        </p>
        <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-[var(--studio-bg)] p-3 font-mono-tabular text-xs leading-relaxed text-[var(--studio-fg-muted)]">
          {teknik.rttm || "RTTM verisi bulunmuyor."}
        </pre>
      </section>
    </div>
  );
}

function HaritaNoktasi({
  nokta,
  indeks,
  renk,
  azaltilmis,
  xAraligi,
  yAraligi,
  onClick,
}: {
  nokta: GommeNoktasi;
  indeks: number;
  renk: string;
  azaltilmis: boolean;
  xAraligi: number;
  yAraligi: number;
  onClick: () => void;
}) {
  const x = Math.max(22, Math.min(578, 300 + (nokta.x / xAraligi) * 245));
  const y = Math.max(22, Math.min(298, 160 - (nokta.y / yAraligi) * 128));
  return (
    <motion.circle
      role="button"
      tabIndex={0}
      aria-label={`${nokta.kod} ses izi, ${nokta.bas.toFixed(2)} ile ${nokta.bit.toFixed(2)} saniye`}
      data-testid="gomme-noktasi"
      cx={300}
      cy={160}
      r={4}
      fill={renk}
      stroke="var(--studio-bg)"
      strokeWidth={1}
      className="cursor-pointer"
      initial={azaltilmis ? false : { cx: 300, cy: 160, opacity: 0.3 }}
      animate={{ cx: x, cy: y, opacity: 0.92 }}
      transition={{ type: "spring", stiffness: 150, damping: 20, delay: azaltilmis ? 0 : Math.min(indeks * 0.008, 0.8) }}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <title>{`${nokta.kod}: ${nokta.bas.toFixed(2)}–${nokta.bit.toFixed(2)} sn`}</title>
    </motion.circle>
  );
}

function MetrikKart({ ad, deger, yon }: { ad: string; deger: number; yon: string }) {
  const yuzde = deger * 100;
  return (
    <div className="rounded-xl border border-[var(--studio-border)] p-3">
      <p className="text-xs text-[var(--studio-fg-muted)]">{ad}</p>
      <p className="mt-1 font-mono-tabular text-xl font-semibold">{yuzde.toFixed(1)}%</p>
      <p className="mt-1 text-xs text-[var(--studio-fg-subtle)]">{yon}</p>
    </div>
  );
}

function ZamanSeritleri({ sonuc, tema }: { sonuc: Sonuc; tema: "dark" | "light" }) {
  const genislik = 720;
  const x = (zaman: number) => Math.max(0, Math.min(genislik, (zaman / Math.max(0.01, sonuc.sure_sn)) * genislik));
  const serit = (ad: string, segmentler: Segment[], renk: string) => (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2" key={ad}>
      <span className="text-xs text-[var(--studio-fg-muted)]">{ad}</span>
      <svg viewBox={`0 0 ${genislik} 18`} preserveAspectRatio="none" className="h-5 w-full rounded bg-[var(--studio-bg)]" role="img" aria-label={`${ad} şeridi`}>
        {segmentler.map((segment, i) => (
          <rect key={`${segment.bas}-${i}`} x={x(segment.bas)} y="2" width={Math.max(1, x(segment.bit) - x(segment.bas))} height="14" rx="3" fill={renk || konusmaciRengiAl(segment.kod, tema)} opacity="0.82" />
        ))}
      </svg>
    </div>
  );
  const referans = sonuc.teknik.referans;
  return (
    <div className="mt-5 space-y-2" aria-label="Referans, sistem ve konuşma bölgeleri">
      <h3 className="text-sm font-semibold">Konuşma bölgeleri şeritleri</h3>
      {referans
        ? serit("Referans", referans, "#38bdf8")
        : <p className="text-xs text-[var(--studio-fg-subtle)]">Referans şeridi için RTTM yükleyin.</p>}
      {serit("Sistem", sonuc.segmentler, "")}
      <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
        <span className="text-xs text-[var(--studio-fg-muted)]">Konuşma</span>
        <svg viewBox={`0 0 ${genislik} 18`} preserveAspectRatio="none" className="h-5 w-full rounded bg-[var(--studio-bg)]" role="img" aria-label="Konuşma bölgeleri şeridi">
          {sonuc.teknik.vad_bolgeleri.map(([bas, bit], i) => (
            <rect key={`${bas}-${i}`} x={x(bas)} y="2" width={Math.max(1, x(bit) - x(bas))} height="14" rx="3" fill="var(--studio-success)" opacity="0.82" />
          ))}
        </svg>
      </div>
    </div>
  );
}

function AsamaGrafik({
  sonuc,
  azaltilmis,
}: {
  sonuc: Sonuc;
  azaltilmis: boolean;
}) {
  const asamalar = [
    ["Ses okuma", sonuc.teknik.asama_sureleri.okuma],
    ["Konuşma bölgeleri", sonuc.teknik.asama_sureleri.vad],
    ["Ses izleri", sonuc.teknik.asama_sureleri.oznitelik],
    ["Gruplama", sonuc.teknik.asama_sureleri.kumeleme],
  ] as const;
  const toplam = Math.max(0.001, asamalar.reduce((sum, [, sure]) => sum + Math.max(0, sure), 0));
  return (
    <div className="mt-4 space-y-3" role="img" aria-label="Aşama süreleri şelale grafiği">
      {asamalar.map(([ad, sure], indeks) => (
        <div key={ad} className="grid grid-cols-[7.5rem_minmax(0,1fr)_4rem] items-center gap-2 text-xs">
          <span>{ad}</span>
          <div className="relative h-4 rounded bg-[var(--studio-bg)]">
            <motion.div
              className="absolute h-full origin-left rounded bg-[var(--studio-accent)]"
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true }}
              transition={{
                duration: azaltilmis ? 0 : 0.6,
                delay: azaltilmis ? 0 : indeks * 0.08,
              }}
              style={{
                left: `${asamalar.slice(0, indeks).reduce((sum, [, onceki]) => sum + Math.max(0, onceki), 0) / toplam * 100}%`,
                width: `${Math.max(1, Math.max(0, sure) / toplam * 100)}%`,
              }}
            />
          </div>
          <span className="text-right font-mono-tabular">{sure.toFixed(2)} sn</span>
        </div>
      ))}
    </div>
  );
}

function BosDurum({ children }: { children: string }) {
  return <p className="mt-4 rounded-xl border border-dashed border-[var(--studio-border)] p-4 text-sm text-[var(--studio-fg-muted)]">{children}</p>;
}
