import { expect, test, type Page } from "@playwright/test";

async function gecmisPaneliniOlc(page: Page) {
  const olcu = await page.getByTestId("gecmis-paneli").evaluate((panel) => {
    const kart = panel.querySelector('[data-testid="gecmis-kaydi"]');
    if (!kart) return null;
    const panelRect = panel.getBoundingClientRect();
    const kartRect = kart.getBoundingClientRect();
    return {
      panel: {
        top: panelRect.top,
        bottom: panelRect.bottom,
        height: panelRect.height,
      },
      kart: {
        top: kartRect.top,
        bottom: kartRect.bottom,
      },
      icerikTasiyor:
        kartRect.top >= panelRect.top && kartRect.bottom <= panelRect.bottom,
    };
  });
  expect(olcu).not.toBeNull();
  expect(olcu!.panel.top).toBe(0);
  expect(olcu!.panel.bottom).toBe(page.viewportSize()!.height);
  expect(olcu!.panel.height).toBe(page.viewportSize()!.height);
  expect(olcu!.icerikTasiyor).toBe(true);
}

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

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("gecmis-dugmesi").click();
    const gecmisKarti = page.getByTestId("gecmis-kaydi");
    await expect(gecmisKarti).toContainText("sldwj_000.0-090.0.wav");
    await gecmisPaneliniOlc(page);
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("gecmis-paneli")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
    await page.getByTestId("gecmis-dugmesi").click();
    await page.getByTestId("gecmis-karartma").click({ position: { x: 8, y: 8 } });
    await expect(page.getByTestId("gecmis-paneli")).toHaveCount(0);

    await page.goto("/");
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Kim, ne zaman konuştu?" })
    ).toBeVisible();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByTestId("gecmis-dugmesi").click();
    const mobilKart = page.getByTestId("gecmis-kaydi");
    await expect(mobilKart).toHaveCount(1);
    await gecmisPaneliniOlc(page);
    await expect(mobilKart).toBeInViewport();
    await page.getByTestId("gecmis-kaydi-ac").click();
    await expect(page).toHaveURL(/\/analiz\/[^/]+\?yerel=1$/);
    await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();
    await expect(page.getByTestId("ozet-cumlesi")).toContainText("3 kişi konuşuyor");
    await expect(page.getByTestId("gecmis-ses-yok")).toBeVisible();
    await page.getByTestId("ayrintilar-dugmesi").click();
    const yenidenAnaliz = page.getByRole("button", { name: "Yeniden analiz et" });
    await expect(yenidenAnaliz).toBeDisabled();
    await page.getByRole("button", { name: "Sunucu kaydını denetle" }).click();
    await expect(yenidenAnaliz).toBeDisabled();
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

  test("50 MB altındaki yüklenmiş sesi geçmişte saklar ve yerel oynatıcıya bağlar", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("Erişim Şifresi").fill("demo-giris");
    await page.getByTestId("giris-dugmesi").click();

    await page.getByTestId("ses-dosya-girdi").setInputFiles({
      name: "gecmis_ses.wav",
      mimeType: "audio/wav",
      buffer: Buffer.alloc(8192),
    });
    await page.getByTestId("analiz-et-dugmesi").click();
    await expect(page).toHaveURL(/\/analiz\/[^/]+$/, { timeout: 15_000 });
    await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();

    await page.getByTestId("gecmis-dugmesi").click();
    await expect(page.getByTestId("gecmis-kaydi")).toContainText("gecmis_ses.wav");
    await page.getByTestId("gecmis-kaydi-ac").click();
    await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();
    await expect(page.getByTestId("gecmis-ses-yok")).toHaveCount(0);
    await expect
      .poll(() =>
        page
          .locator('[data-testid="ana-ses"]')
          .evaluate((audio) => (audio as HTMLAudioElement).src)
      )
      .toMatch(/^blob:/);
  });

  test("bağlantı analizini geçmişe kaydeder ve sesten yoksun yerel sonucu açar", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByLabel("Erişim Şifresi").fill("demo-giris");
    await page.getByTestId("giris-dugmesi").click();
    await page.getByTestId("baglantidan-ekle-dugmesi").click();
    await page
      .getByTestId("ses-baglantisi-girdisi")
      .fill("https://example.com/kayit.wav");
    await page.getByTestId("baglanti-analiz-dugmesi").click();

    await expect(page).toHaveURL(/\/analiz\/[^/]+$/, { timeout: 15_000 });
    await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();
    await page.getByTestId("gecmis-dugmesi").click();
    await expect(page.getByTestId("gecmis-kaydi")).toContainText("baglantidan-ses.wav");
    await page.getByTestId("gecmis-kaydi-ac").click();

    await expect(page).toHaveURL(/\/analiz\/[^/]+\?yerel=1$/);
    await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();
    await expect(page.getByTestId("gecmis-ses-yok")).toHaveText(
      "Ses bu cihazda saklanmadı."
    );
    await expect
      .poll(() =>
        page
          .locator('[data-testid="ana-ses"]')
          .evaluate((audio) => (audio as HTMLAudioElement).src)
      )
      .toBe("");
  });
});
