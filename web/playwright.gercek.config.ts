import { defineConfig, devices } from "@playwright/test";

/**
 * Gerçek API ile uçtan uca testler (MSW yok).
 * Sahte işleyiciyle (model indirmeden) başlatılan FastAPI katmanı, derlenmiş arayüzü
 * (web/dist) ve /api uçlarını aynı kaynaktan sunar. Önce `npm run build` çalışmış olmalıdır.
 * Python yorumlayıcısı KT_PYTHON ile verilir (varsayılan: python).
 */
const PORT = 7861;

export default defineConfig({
  testDir: "./e2e-gercek",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
  },
  webServer: {
    command: `${process.env.KT_PYTHON ?? "python"} e2e-gercek/gercek_api_sunucu.py --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/saglik`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
