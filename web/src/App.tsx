import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuroraArkaPlan } from "@/components/studyo/AuroraArkaPlan";
import { UstBaslik } from "@/components/studyo/UstBaslik";
import { OturumSaglayici, useOturum } from "@/context/OturumContext";
import { TemaSaglayici } from "@/context/TemaContext";
import { IlerlemeSayfasi } from "@/pages/IlerlemeSayfasi";
import { KarsilamaSayfasi } from "@/pages/KarsilamaSayfasi";
import { KilitSayfasi } from "@/pages/KilitSayfasi";
import { SonucYerTutucuSayfasi } from "@/pages/SonucYerTutucuSayfasi";

const sorguIstemcisi = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function UygulamaIcerigi() {
  const { oturumAcik } = useOturum();

  return (
    <div className="relative min-h-screen text-[var(--studio-fg)]">
      <AuroraArkaPlan />
      <UstBaslik />

      {!oturumAcik ? (
        <KilitSayfasi />
      ) : (
        <Routes>
          <Route path="/" element={<KarsilamaSayfasi />} />
          <Route path="/analiz/:id/ilerleme" element={<IlerlemeSayfasi />} />
          <Route path="/analiz/:id" element={<SonucYerTutucuSayfasi />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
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
