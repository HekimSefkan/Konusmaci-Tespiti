import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";
import type { Sonuc } from "@/api/sozlesme";
import { SayarakSayi } from "@/components/studyo/SayarakSayi";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import { sayilariAyir } from "@/lib/konusma";
import { sureBicimle } from "@/lib/sure";

interface AcilisSahnesiProps {
  sonuc: Sonuc;
}

const KELIME_ARALIGI_SN = 0.035;

/**
 * Sonucun ilk sahnesi: özet cümlesi büyük yazıyla gelir, cümledeki sayılar 0'dan
 * sayarak yerine oturur; altında süre, değişim sayısı ve işlem süresi durur.
 * Teknik terim içermez.
 */
export function AcilisSahnesi({ sonuc }: AcilisSahnesiProps) {
  const azaltilmis = useAzaltilmisHareket();
  const kelimeler = sonuc.ozet.cumle.split(/\s+/).filter(Boolean);

  return (
    <section
      data-testid="acilis-sahnesi"
      aria-labelledby="ozet-cumlesi"
      className="relative"
    >
      <motion.p
        initial={azaltilmis ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--studio-success)]"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span className="shrink-0">Analiz tamamlandı</span>
        <span className="truncate font-normal normal-case tracking-normal text-[var(--studio-fg-muted)]">
          · {sonuc.dosya_adi}
        </span>
      </motion.p>

      <h1
        id="ozet-cumlesi"
        data-testid="ozet-cumlesi"
        className="mt-3 text-[28px] font-bold leading-[1.12] tracking-[-0.03em] text-[var(--studio-fg)] sm:text-4xl lg:text-[38px] xl:text-[42px]"
      >
        {kelimeler.map((kelime, i) => (
          <motion.span
            key={`${kelime}-${i}`}
            initial={azaltilmis ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              type: "spring",
              stiffness: 220,
              damping: 22,
              delay: azaltilmis ? 0 : 0.18 + i * KELIME_ARALIGI_SN,
            }}
            className="inline-block whitespace-pre"
          >
            {sayilariAyir(kelime).map((parca, j) =>
              parca.tip === "sayi" ? (
                <SayarakSayi
                  key={j}
                  deger={parca.deger ?? 0}
                  ondalik={parca.ondalik}
                  minHane={parca.minHane}
                  baslangic={0}
                  sureMs={1200}
                  gecikmeMs={azaltilmis ? 0 : 280 + i * 20}
                  className="text-[var(--studio-accent)]"
                />
              ) : (
                <span key={j}>{parca.ham}</span>
              )
            )}
            {i < kelimeler.length - 1 ? " " : ""}
          </motion.span>
        ))}
      </h1>

      <motion.dl
        initial={azaltilmis ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: azaltilmis ? 0 : 0.5 + kelimeler.length * 0.02 }}
        className="mt-6 flex flex-wrap gap-x-9 gap-y-4"
      >
        <Istatistik etiket="Kayıt süresi">
          <SayarakSayi
            deger={sonuc.sure_sn}
            bicimle={sureBicimle}
            baslangic={0}
            sureMs={1300}
            gecikmeMs={azaltilmis ? 0 : 700}
          />
        </Istatistik>
        <Istatistik etiket="Konuşmacı değişimi">
          <SayarakSayi
            deger={sonuc.ozet.degisim_sayisi}
            baslangic={0}
            sureMs={1300}
            gecikmeMs={azaltilmis ? 0 : 760}
          />
          <span className="ml-1.5 text-base font-medium text-[var(--studio-fg-muted)]">
            kez
          </span>
        </Istatistik>
        <Istatistik etiket="İşlem süresi">
          <SayarakSayi
            deger={sonuc.islem_sn}
            ondalik={1}
            sonEk=" sn"
            baslangic={0}
            sureMs={1300}
            gecikmeMs={azaltilmis ? 0 : 820}
          />
        </Istatistik>
      </motion.dl>
    </section>
  );
}

function Istatistik({
  etiket,
  children,
}: {
  etiket: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-[7.5rem]">
      <dt className="text-xs font-medium uppercase tracking-wider text-[var(--studio-fg-subtle)]">
        {etiket}
      </dt>
      <dd className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[var(--studio-fg)] font-mono-tabular">
        {children}
      </dd>
    </div>
  );
}
