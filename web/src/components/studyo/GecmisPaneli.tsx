import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { History, Trash2, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAzaltilmisHareket } from "@/hooks/useAzaltilmisHareket";
import {
  GECMIS_GUNCELLENDI_OLAYI,
  gecmisKayitlariniGetir,
  gecmisKaydiSil,
  tumGecmisiSil,
  type GecmisKaydi,
} from "@/lib/gecmis";
import { sureBicimle } from "@/lib/sure";

export function GecmisPaneli() {
  const [acik, setAcik] = useState(false);
  const [kayitlar, setKayitlar] = useState<GecmisKaydi[]>([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const azaltilmis = useAzaltilmisHareket();
  const navigate = useNavigate();

  const yenile = useCallback(async () => {
    setYukleniyor(true);
    try {
      setKayitlar(await gecmisKayitlariniGetir());
    } catch {
      setKayitlar([]);
    } finally {
      setYukleniyor(false);
    }
  }, []);

  useEffect(() => {
    const guncellendi = () => void yenile();
    window.addEventListener(GECMIS_GUNCELLENDI_OLAYI, guncellendi);
    return () => window.removeEventListener(GECMIS_GUNCELLENDI_OLAYI, guncellendi);
  }, [yenile]);

  useEffect(() => {
    if (acik) void yenile();
  }, [acik, yenile]);

  useEffect(() => {
    if (!acik) return undefined;
    const escapeIleKapat = (olay: KeyboardEvent) => {
      if (olay.key === "Escape") setAcik(false);
    };
    const oncekiTasirma = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", escapeIleKapat);
    return () => {
      document.body.style.overflow = oncekiTasirma;
      window.removeEventListener("keydown", escapeIleKapat);
    };
  }, [acik]);

  const tumunuTemizle = async () => {
    if (!window.confirm("Tarayıcıdaki tüm analiz geçmişi silinsin mi?")) return;
    await tumGecmisiSil();
    setKayitlar([]);
  };

  const kaydiSil = async (id: string) => {
    await gecmisKaydiSil(id);
    setKayitlar((onceki) => onceki.filter((kayit) => kayit.id !== id));
  };

  return (
    <>
      <Button
        type="button"
        variant="glass"
        size="sm"
        onClick={() => setAcik(true)}
        aria-label="Analiz geçmişini aç"
        data-testid="gecmis-dugmesi"
      >
        <History className="h-4 w-4" />
        <span className="hidden sm:inline">Geçmiş</span>
      </Button>

      {createPortal(
        <AnimatePresence>
          {acik && (
            <>
              <motion.button
                type="button"
                aria-label="Geçmiş panelini kapat"
                data-testid="gecmis-karartma"
                className="fixed inset-0 z-40 cursor-default bg-slate-950/45 backdrop-blur-[2px]"
                initial={azaltilmis ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={azaltilmis ? undefined : { opacity: 0 }}
                transition={{ duration: azaltilmis ? 0 : 0.18 }}
                onClick={() => setAcik(false)}
              />
              <motion.aside
                role="dialog"
                aria-modal="true"
                aria-labelledby="gecmis-baslik"
                data-testid="gecmis-paneli"
                className="glass-card fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--studio-border)] shadow-2xl"
                initial={azaltilmis ? false : { x: "100%" }}
                animate={{ x: 0 }}
                exit={azaltilmis ? undefined : { x: "100%" }}
                transition={
                  azaltilmis
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 260, damping: 28 }
                }
              >
              <header className="flex items-center justify-between border-b border-[var(--studio-border)] px-5 py-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-accent)]">
                    Ses stüdyosu
                  </p>
                  <h2 id="gecmis-baslik" className="mt-1 text-xl font-semibold">
                    Analiz geçmişi
                  </h2>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Geçmiş panelini kapat"
                  onClick={() => setAcik(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </header>

              {kayitlar.length > 0 && (
                <div className="flex justify-end px-5 pt-4">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void tumunuTemizle()}
                    data-testid="gecmis-tumunu-temizle"
                  >
                    <Trash2 className="h-4 w-4" />
                    Tümünü temizle
                  </Button>
                </div>
              )}

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
                {yukleniyor ? (
                  <p role="status" className="py-8 text-center text-sm text-[var(--studio-fg-muted)]">
                    Geçmiş yükleniyor…
                  </p>
                ) : kayitlar.length === 0 ? (
                  <div
                    data-testid="gecmis-bos-durum"
                    className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--studio-border)] px-6 text-center"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--studio-accent)]/10 text-[var(--studio-accent)]">
                      <History className="h-6 w-6" />
                    </span>
                    <h3 className="mt-4 font-semibold">Henüz analiz yok</h3>
                    <p className="mt-1 text-sm text-[var(--studio-fg-muted)]">
                      Tamamlanan kayıtlar burada görünür.
                    </p>
                  </div>
                ) : (
                  kayitlar.map((kayit) => (
                    <article
                      key={kayit.id}
                      className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-bg-elevated)]/70 p-3 transition-colors hover:border-[var(--studio-accent)]/45"
                      data-testid="gecmis-kaydi"
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          className="min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--studio-accent)]"
                          onClick={() => {
                            setAcik(false);
                            navigate(`/analiz/${encodeURIComponent(kayit.id)}?yerel=1`);
                          }}
                          data-testid="gecmis-kaydi-ac"
                        >
                          <span className="block truncate text-sm font-semibold text-[var(--studio-fg)]">
                            {kayit.sonuc.dosya_adi}
                          </span>
                          <span className="mt-1 block text-xs text-[var(--studio-fg-muted)]">
                            {new Intl.DateTimeFormat("tr-TR", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            }).format(kayit.tarih)}
                          </span>
                          <span className="mt-1 block text-xs text-[var(--studio-fg-muted)]">
                            {sureBicimle(kayit.sonuc.sure_sn)} ·{" "}
                            {kayit.sonuc.konusmacilar.length} konuşmacı
                          </span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`${kayit.sonuc.dosya_adi} kaydını sil`}
                          onClick={() => void kaydiSil(kayit.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div
                        aria-hidden="true"
                        className="mt-3 flex h-7 items-center gap-[2px] overflow-hidden rounded-lg bg-[var(--studio-bg)]/65 px-2"
                      >
                        {Array.from({ length: 44 }, (_, index) => {
                          const zaman =
                            (index / 44) * kayit.sonuc.sure_sn;
                          const segment = kayit.sonuc.segmentler.find(
                            (parca) => parca.bas <= zaman && parca.bit >= zaman
                          );
                          const kisi = kayit.sonuc.konusmacilar.find(
                            (konusmaci) => konusmaci.kod === segment?.kod
                          );
                          const yukseklik = 4 + ((index * 17 + kayit.id.length * 3) % 18);
                          return (
                            <span
                              key={index}
                              className="min-w-[2px] flex-1 rounded-full"
                              style={{
                                height: `${yukseklik}px`,
                                backgroundColor: kisi?.renk ?? "var(--studio-fg-subtle)",
                                opacity: segment ? 0.88 : 0.28,
                              }}
                            />
                          );
                        })}
                      </div>
                    </article>
                  ))
                )}
              </div>
              <p className="border-t border-[var(--studio-border)] px-5 py-4 text-xs text-[var(--studio-fg-muted)]">
                Geçmiş yalnızca bu tarayıcıda saklanır.
              </p>
              </motion.aside>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
