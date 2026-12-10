import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, AudioWaveform } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";

const ADIMLAR = [
  { baslik: "Önce ses dalgasına bakarız", metin: "Kayıttaki ses, zaman boyunca yükselip alçalır.", tur: "dalga" },
  { baslik: "Konuşulan yerleri buluruz", metin: "Sessiz bölümleri ayırıp yalnızca konuşmaya odaklanırız.", tur: "bolge" },
  { baslik: "Sesi küçük pencerelere böleriz", metin: "Her pencere yaklaşık 1,5 saniyedir.", tur: "pencere" },
  { baslik: "Her pencere bir ses izine dönüşür", metin: "Bu iz, sesin ayırt edici özelliklerini sayılarla özetler.", tur: "nokta" },
  { baslik: "Benzer izleri renk renk toplarız", metin: "Bir renkteki noktalar benzer ses parçalarını gösterir.", tur: "kume" },
  { baslik: "Sonuç dalgada görünür", metin: "Renkler, kimin hangi zaman aralığında konuştuğunu anlatır.", tur: "renkli" },
] as const;

export function NasilCalisirSayfasi() {
  const azaltilmis = useAzaltilmisHareket();
  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
      <Button asChild variant="ghost" size="sm">
        <Link to="/">
          <ArrowLeft className="h-4 w-4" />
          <span>Stüdyoya dön</span>
        </Link>
      </Button>

      <header className="mb-12 mt-8 max-w-2xl">
        <p className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-[var(--studio-accent)]">
          <AudioWaveform className="h-4 w-4" /> Kısa bir ses yolculuğu
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
          Nasıl çalışır?
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--studio-fg-muted)] sm:text-lg">
          Bir kayıttaki sesleri adım adım gruplar, konuşma akışını anlaşılır hale getiririz.
        </p>
      </header>

      <div className="relative space-y-5 before:absolute before:bottom-8 before:left-6 before:top-8 before:w-px before:bg-[var(--studio-border-strong)] sm:space-y-8">
        {ADIMLAR.map((adim, indeks) => (
          <motion.section
            key={adim.tur}
            initial={azaltilmis ? false : { opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: azaltilmis ? 0 : 0.55, delay: azaltilmis ? 0 : 0.04 }}
            className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-3 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-5"
          >
            <span className="z-10 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--studio-border-strong)] bg-[var(--studio-bg)] font-mono-tabular text-sm text-[var(--studio-accent)]">
              {String(indeks + 1).padStart(2, "0")}
            </span>
            <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 p-4 sm:p-6">
              <h2 className="text-lg font-semibold sm:text-xl">{adim.baslik}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--studio-fg-muted)] sm:text-base">
                {adim.metin}
              </p>
              <HikayeCizimi tur={adim.tur} indeks={indeks} />
            </div>
          </motion.section>
        ))}
      </div>

      <section className="mt-10 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 p-5 sm:p-7">
        <h2 className="text-xl font-semibold">Sonuçlarda neler göreceksin?</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--studio-fg-muted)]">
          Konuşmacı grupları, konuşma süreleri ve renkli zaman çizelgesi. Her zaman aralığını seçip kaydı dinleyebilirsin.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/">
              Sonuçlara git <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <span className="self-center text-xs text-[var(--studio-fg-subtle)]">
            Önizleme: konuşmacı renkleri ve zaman çizelgesi
          </span>
        </div>
      </section>

      <section className="mt-5 rounded-2xl border border-[var(--studio-border)] p-5 sm:p-7">
        <h2 className="text-xl font-semibold">Neleri akılda tutmalı?</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--studio-fg-muted)]">
          <li>İki kişi aynı anda konuşursa sesleri ayırmak zorlaşabilir.</li>
          <li>Mikrofon ve kayıt ortamı sonucu etkileyebilir.</li>
          <li>İşlem süresi kullanılan cihazın CPU hızına bağlıdır.</li>
        </ul>
      </section>
    </main>
  );
}

function HikayeCizimi({ tur, indeks }: { tur: (typeof ADIMLAR)[number]["tur"]; indeks: number }) {
  const renkler = ["#5ca8ff", "#ff9e44", "#2dd4bf", "#fb7185"];
  const x = (zaman: number) => 16 + zaman * 6.7;
  const gorunum = ADIMLAR.slice(0, indeks + 1).map((adim) => adim.tur);
  return (
    <svg
      viewBox="0 0 720 112"
      role="img"
      aria-label={tur === "dalga" ? "Ses dalgası" : tur === "bolge" ? "Konuşma bölgeleri" : tur === "pencere" ? "Bir buçuk saniyelik pencereler" : tur === "nokta" ? "Ses izi noktaları" : tur === "kume" ? "Gruplanmış ses izleri" : "Konuşmacı renklerine ayrılmış ses dalgası"}
      className="mt-5 h-auto w-full overflow-visible"
    >
      {gorunum.includes("dalga") && (
        <path
          d={Array.from({ length: 70 }, (_, i) => {
            const y = 56 + Math.sin(i * 1.7) * (8 + Math.abs(Math.cos(i * 0.47)) * 30);
            return `${i === 0 ? "M" : "L"} ${x(i)} ${y.toFixed(1)}`;
          }).join(" ")}
          fill="none"
          stroke="var(--studio-fg-subtle)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {gorunum.includes("bolge") && [[7, 18], [25, 38], [48, 62]].map(([bas, bit], i) => (
        <rect key={i} x={x(bas)} y="16" width={(bit - bas) * 6.7} height="80" rx="8" fill="var(--studio-success)" opacity="0.22" />
      ))}
      {gorunum.includes("pencere") && Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={x(i * 8 + 4)} y="24" width="46" height="64" rx="6" fill="none" stroke="var(--studio-accent)" strokeDasharray="4 4" opacity="0.8" />
      ))}
      {gorunum.includes("nokta") && Array.from({ length: 15 }, (_, i) => (
        <circle key={i} cx={110 + i * 36} cy={48 + Math.sin(i * 2.4) * 24} r="5" fill="var(--studio-accent)" />
      ))}
      {gorunum.includes("kume") && Array.from({ length: 18 }, (_, i) => {
        const group = i % 3;
        const centers = [[170, 45], [360, 66], [550, 42]];
        const [cx, cy] = centers[group];
        return <circle key={i} cx={cx + Math.sin(i * 5.2) * 44} cy={cy + Math.cos(i * 3.8) * 20} r="5" fill={renkler[group]} />;
      })}
      {gorunum.includes("renkli") && Array.from({ length: 70 }, (_, i) => (
        <line key={i} x1={x(i)} x2={x(i)} y1="53" y2={56 + Math.sin(i * 1.7) * (8 + Math.abs(Math.cos(i * 0.47)) * 30)} stroke={renkler[Math.floor(i / 18) % renkler.length]} strokeWidth="3" strokeLinecap="round" />
      ))}
    </svg>
  );
}
