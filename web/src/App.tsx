import { Suspense, lazy } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuroraArkaPlan } from "@/components/studyo/AuroraArkaPlan";
import { UstBaslik } from "@/components/studyo/UstBaslik";
import { OturumSaglayici, useOturum } from "@/context/OturumContext";
import { TemaSaglayici } from "@/context/TemaContext";
import { IlerlemeSayfasi } from "@/pages/IlerlemeSayfasi";
import { KilitSayfasi } from "@/pages/KilitSayfasi";

const KarsilamaSayfasi = lazy(() =>
  import("@/pages/KarsilamaSayfasi").then((modul) => ({ default: modul.KarsilamaSayfasi }))
);
const SonucSayfasi = lazy(() =>
  import("@/pages/SonucSayfasi").then((modul) => ({ default: modul.SonucSayfasi }))
);
const NasilCalisirSayfasi = lazy(() =>
  import("@/pages/NasilCalisirSayfasi").then((modul) => ({
    default: modul.NasilCalisirSayfasi,
  }))
);

const sorguIstemcisi = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function UygulamaIcerigi() {
  const { oturumAcik, denetleniyor } = useOturum();

  return (
    <div className="relative min-h-screen text-[var(--studio-fg)]">
      <AuroraArkaPlan />
      <UstBaslik />

      {denetleniyor ? (
        <main
          role="status"
          data-testid="oturum-denetleniyor"
          className="mx-auto max-w-6xl px-4 py-16 text-[var(--studio-fg-muted)]"
        >
          Oturum denetleniyor…
        </main>
      ) : !oturumAcik ? (
        <KilitSayfasi />
      ) : (
        <Suspense
          fallback={
            <main className="mx-auto max-w-6xl px-4 py-16 text-[var(--studio-fg-muted)]">
              Sayfa hazırlanıyor…
            </main>
          }
        >
          <Routes>
            <Route path="/" element={<KarsilamaSayfasi />} />
            <Route path="/nasil-calisir" element={<NasilCalisirSayfasi />} />
            <Route path="/analiz/:id/ilerleme" element={<IlerlemeSayfasi />} />
            <Route path="/analiz/:id" element={<SonucSayfasi />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      )}
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={sorguIstemcisi}>
        <TemaSaglayici>
          <OturumSaglayici>
            <BrowserRouter>
              <UygulamaIcerigi />
            </BrowserRouter>
          </OturumSaglayici>
        </TemaSaglayici>
      </QueryClientProvider>
    </MotionConfig>
  );
}

export default App;
