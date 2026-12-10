import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ArrowDownToLine, Play } from "lucide-react";
import type { KonusmaciBilgisi, Segment } from "@/api/sozlesme";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import {
  ortalamaKaydirmasi,
  sanalAralik,
  sureYazisi,
  zamanEtiketi,
} from "@/lib/konusma";
import type { SesMotoru } from "@/lib/oynatici";
import { cn } from "@/lib/utils";

interface KonusmaAkisiProps {
  /** `bas`'a göre sıralı segmentler */
  segmentler: readonly Segment[];
  konusmacilar: KonusmaciBilgisi[];
  motor: SesMotoru;
  renkBul: (kod: string) => string;
  adBul: (kod: string) => string;
  aktifIndeks: number;
  caliyor: boolean;
}

/** Sabit satır yüksekliği: sanal liste yalnızca görünen satırları çizer. */
export const BALON_SATIR_YUKSEKLIGI = 66;
const TAKIP_BEKLEME_MS = 4200;

/**
 * Sohbet uygulaması gibi konuşma balonları: renk, ad, başlangıç zamanı ve süre.
 * Tıklanan balon o andan itibaren çalar; çalarken aktif balon vurgulanır ve akış
 * kendiliğinden kayar. Binlerce balonda akıcı kalması için liste sanaldır.
 */
export function KonusmaAkisi({
  segmentler,
  konusmacilar,
  motor,
  renkBul,
  adBul,
  aktifIndeks,
  caliyor,
}: KonusmaAkisiProps) {
  const azaltilmis = useAzaltilmisHareket();
  const kapRef = useRef<HTMLDivElement | null>(null);
  const takipRef = useRef(true);
  const takipZamanlayiciRef = useRef(0);
  const [kaydirma, setKaydirma] = useState(0);
  const [gorunumYuksekligi, setGorunumYuksekligi] = useState(480);
  const [takip, setTakip] = useState(true);

  const taraflar = useMemo(
    () => new Map(konusmacilar.map((k, i) => [k.kod, i % 2 === 0 ? "sol" : "sag"])),
    [konusmacilar]
  );
  const enUzunSure = useMemo(
    () => segmentler.reduce((m, s) => Math.max(m, s.bit - s.bas), 0.1),
    [segmentler]
  );

  const aralik = sanalAralik(
    kaydirma,
    gorunumYuksekligi,
    BALON_SATIR_YUKSEKLIGI,
    segmentler.length
  );

  // Görünüm yüksekliğini izle
  useEffect(() => {
    const kap = kapRef.current;
    if (!kap) return undefined;
    const olc = () => setGorunumYuksekligi(kap.clientHeight || 480);
    olc();
    if (typeof ResizeObserver === "undefined") return undefined;
    const gozlemci = new ResizeObserver(olc);
    gozlemci.observe(kap);
    return () => gozlemci.disconnect();
  }, []);

  // Etkin balonun içindeki ilerleme dolgusu: yalnızca transform, doğrudan DOM
  useEffect(() => {
    if (azaltilmis) return undefined;
    return motor.kareyeAboneOl((kare) => {
      const kap = kapRef.current;
      if (!kap) return;
      const dolgu = kap.querySelector<HTMLElement>(
        '.balon-ilerleme[data-aktif="1"]'
      );
      if (!dolgu) return;
      const bas = Number(dolgu.dataset.bas);
      const bit = Number(dolgu.dataset.bit);
      const oran = bit > bas ? Math.min(1, Math.max(0, (kare.zaman - bas) / (bit - bas))) : 0;
      dolgu.style.transform = `scaleX(${oran.toFixed(4)})`;
    });
  }, [azaltilmis, motor]);

  const takibiBaslat = useCallback(() => {
    window.clearTimeout(takipZamanlayiciRef.current);
    takipRef.current = true;
    setTakip(true);
  }, []);

  const kullaniciKaydirdi = useCallback(() => {
    takipRef.current = false;
    setTakip(false);
    window.clearTimeout(takipZamanlayiciRef.current);
    takipZamanlayiciRef.current = window.setTimeout(() => {
      takipRef.current = true;
      setTakip(true);
    }, TAKIP_BEKLEME_MS);
  }, []);

  useEffect(
    () => () => window.clearTimeout(takipZamanlayiciRef.current),
    []
  );

  const etkinBalonaKaydir = useCallback(
    (indeks: number, yumusak: boolean) => {
      const kap = kapRef.current;
      if (!kap || indeks < 0) return;
      const hedef = ortalamaKaydirmasi(
        indeks,
        kap.clientHeight,
        BALON_SATIR_YUKSEKLIGI,
        segmentler.length
      );
      if (typeof kap.scrollTo === "function") {
        kap.scrollTo({ top: hedef, behavior: yumusak ? "smooth" : "auto" });
      } else {
        kap.scrollTop = hedef;
      }
    },
    [segmentler.length]
  );

  // Çalarken aktif balon değiştikçe akış kendiliğinden kayar
  useEffect(() => {
    if (!caliyor || aktifIndeks < 0 || !takipRef.current) return;
    etkinBalonaKaydir(aktifIndeks, !azaltilmis);
  }, [aktifIndeks, azaltilmis, caliyor, etkinBalonaKaydir]);

  const balonaTikla = (segment: Segment) => {
    takibiBaslat();
    void motor.buradanCal(segment.bas);
  };

  if (segmentler.length === 0) {
    return (
      <p className="text-sm text-[var(--studio-fg-muted)]">
        Konuşma akışı oluşturulamadı: kayıtta konuşma bulunamadı.
      </p>
    );
  }

  const gorunenler: number[] = [];
  for (let i = aralik.bas; i < aralik.bit; i += 1) gorunenler.push(i);
  const takipChipiGoster = caliyor && !takip && aktifIndeks >= 0;

  return (
    <div data-testid="konusma-akisi" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[var(--studio-fg)]">
            Konuşma akışı
          </h2>
          <p className="text-xs text-[var(--studio-fg-muted)]">
            Bir balona dokunun, o andan itibaren çalsın.{" "}
            <span className="tabular-nums" data-testid="balon-sayisi">
              {segmentler.length}
            </span>{" "}
            söz
          </p>
        </div>
      </div>

      <div className="relative">
        <div
          ref={kapRef}
          data-testid="konusma-akisi-liste"
          role="list"
          aria-label="Konuşma balonları"
          tabIndex={0}
          onScroll={(olay) => setKaydirma(olay.currentTarget.scrollTop)}
          onWheel={kullaniciKaydirdi}
          onTouchStart={kullaniciKaydirdi}
          style={{
            // Az balon varsa liste içeriğe göre kısalır; çoksa görünüm yüksekliğiyle sınırlanır
            height: `min(62vh, 540px, ${segmentler.length * BALON_SATIR_YUKSEKLIGI + 2}px)`,
          }}
          className="akis-liste relative overflow-y-auto overscroll-contain rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/55 px-3 sm:px-5"
        >
          <div
            style={{
              height: segmentler.length * BALON_SATIR_YUKSEKLIGI,
              position: "relative",
            }}
          >
            {gorunenler.map((indeks) => {
              const seg = segmentler[indeks];
              const renk = renkBul(seg.kod);
              const sol = taraflar.get(seg.kod) !== "sag";
              const sure = seg.bit - seg.bas;
              const genislik = 60 + 34 * Math.sqrt(Math.min(1, sure / enUzunSure));
              const aktif = indeks === aktifIndeks;

              return (
                <div
                  key={indeks}
                  role="listitem"
                  className={cn(
                    "absolute inset-x-0 flex items-center",
                    sol ? "justify-start" : "justify-end"
                  )}
                  style={{
                    top: indeks * BALON_SATIR_YUKSEKLIGI,
                    height: BALON_SATIR_YUKSEKLIGI,
                  }}
                >
                  <button
                    type="button"
                    data-testid="konusma-balonu"
                    data-index={indeks}
                    data-kod={seg.kod}
                    data-bas={seg.bas}
                    data-aktif={aktif ? "1" : "0"}
                    data-bosluk-oynat="1"
                    aria-label={`${adBul(seg.kod)}, ${zamanEtiketi(seg.bas)}, ${sureYazisi(sure)}. Buradan çal`}
                    aria-current={aktif ? "true" : undefined}
                    onClick={() => balonaTikla(seg)}
                    className={cn(
                      "balon group relative flex min-w-[min(100%,15rem)] items-center gap-3 overflow-hidden px-3.5 py-2 text-left",
                      sol ? "rounded-2xl rounded-bl-md" : "rounded-2xl rounded-br-md"
                    )}
                    style={
                      {
                        "--balon-renk": renk,
                        width: `${genislik}%`,
                        height: BALON_SATIR_YUKSEKLIGI - 14,
                      } as CSSProperties
                    }
                  >
                    <span
                      key={aktif ? "etkin" : "pasif"}
                      aria-hidden="true"
                      className="balon-ilerleme"
                      data-aktif={aktif ? "1" : "0"}
                      data-bas={seg.bas}
                      data-bit={seg.bit}
                    />
                    <span
                      aria-hidden="true"
                      className="relative h-3 w-3 shrink-0 rounded-full"
                      style={{ background: renk, boxShadow: `0 0 10px ${renk}` }}
                    />
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[var(--studio-fg)]">
                        {adBul(seg.kod)}
                      </span>
                      <span className="block text-xs text-[var(--studio-fg-muted)] tabular-nums">
                        {zamanEtiketi(seg.bas)} · {sureYazisi(sure)}
                      </span>
                    </span>
                    <Play
                      aria-hidden="true"
                      className="relative h-4 w-4 shrink-0 fill-current opacity-0 transition-opacity group-hover:opacity-70 group-focus-visible:opacity-70"
                      style={{ color: renk, opacity: aktif ? 0.95 : undefined }}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {takipChipiGoster && (
          <button
            type="button"
            data-testid="oynatilana-don"
            onClick={() => {
              takibiBaslat();
              etkinBalonaKaydir(aktifIndeks, !azaltilmis);
            }}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--studio-border-strong)] bg-[var(--studio-glass-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--studio-fg)] shadow-lg backdrop-blur"
          >
            <ArrowDownToLine className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
            Oynatılana dön
          </button>
        )}
      </div>
    </div>
  );
}
