import { expect, test } from "@playwright/test";

test.describe("Konuşmacı Tespiti E2E: Yükleme → İlerleme → Tamam", () => {
  test("kilit açma, örnek ses yükleme, canlı 4 aşamalı ilerleme ve sonuç ekranına geçiş", async ({
    page,
  }) => {
    await page.goto("/");

    // 1) Demo kilidi ekranı
    await expect(
      page.getByRole("heading", { name: "Stüdyo Erişim Kilidi" })
    ).toBeVisible();

    await page.getByLabel("Erişim Şifresi").fill("demo-giris");
    await page.getByTestId("giris-dugmesi").click();

    // 2) Karşılama + yükleme ekranı
    await expect(
      page.getByRole("heading", { name: "Kim, ne zaman konuştu?" })
    ).toBeVisible();

    // Örnek kayıt seç ve tarayıcıda anlık dalga çizimini doğrula
    await page.getByTestId("ornek-kayit-baglantisi").click();
    // Örnek listesi GET /api/ornekler ile gelir
    await page.getByTestId("ornek-sldwj_000.0-090.0").click();

    await expect(page.getByTestId("secili-dosya-adi")).toHaveText(
      "sldwj_000.0-090.0.wav"
    );
    await expect(page.getByTestId("ses-dalga-tuvali")).toBeVisible();

    // İsteğe bağlı ayarları aç ve açıklamaların göründüğünü doğrula
    await page.getByTestId("istege-bagli-ayarlar-tetik").click();
    await expect(page.getByLabel("Konuşmacı sayısı")).toBeVisible();

    // 3) Analizi başlat -> Canlı ilerleme ekranı
    await page.getByTestId("analiz-et-dugmesi").click();

    await expect(page).toHaveURL(/\/analiz\/.+\/ilerleme/);
    await expect(page.getByTestId("hat-dugumu-okuma")).toBeVisible();
    await expect(page.getByTestId("hat-dugumu-vad")).toBeVisible();
    await expect(page.getByTestId("hat-dugumu-oznitelik")).toBeVisible();
    await expect(page.getByTestId("hat-dugumu-kumeleme")).toBeVisible();

    // VAD tamamlanınca konuşma bölgeleri rozetinin ve dalga üzerindeki katmanın belirmesi
    await expect(page.getByTestId("vad-rozeti")).toBeVisible({
      timeout: 10_000,
    });

    // Ses izleri aşamasında yüzde göstergesi
    await expect(page.getByTestId("oznitelik-yuzde")).toBeVisible({
      timeout: 10_000,
    });

    // 4) SSE tamam olayıyla sonuç ekranına geçiş
    await expect(page).toHaveURL(/\/analiz\/[^/]+$/, { timeout: 15_000 });
    await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();
    await expect(page.getByTestId("ozet-cumlesi")).toContainText("3 kişi konuşuyor");
    await expect(page.getByText("sldwj_000.0-090.0.wav")).toBeVisible();
  });

  test("bozuk dosya adında SSE hata kartını ve çözüm önerilerini gösterir", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("Erişim Şifresi").fill("demo-giris");
    await page.getByTestId("giris-dugmesi").click();

    await page.getByTestId("ses-dosya-girdi").setInputFiles({
      name: "bozuk_kayit_hata.wav",
      mimeType: "audio/wav",
      buffer: Buffer.from("RIFF0000WAVEfmt "),
    });

    await expect(page.getByTestId("secili-dosya-adi")).toHaveText(
      "bozuk_kayit_hata.wav"
    );
    await page.getByTestId("analiz-et-dugmesi").click();

    await expect(page.getByTestId("ilerleme-hata-karti")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(/Önerilen adımlar/i)).toBeVisible();
  });
});
