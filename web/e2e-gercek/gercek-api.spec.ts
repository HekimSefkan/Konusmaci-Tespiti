import { expect, test, type Page } from "@playwright/test";

/**
 * MSW olmadan, sahte işleyiciyle başlatılan gerçek FastAPI katmanına karşı uçtan uca akış.
 * Sunucu: e2e-gercek/gercek_api_sunucu.py (demo şifresi: demo-giris; örnekler: abjxc_tam, kisa_toplanti).
 */

async function girisYap(page: Page) {
  await page.goto("/");
  await page.getByLabel("Erişim Şifresi").fill("demo-giris");
  await page.getByTestId("giris-dugmesi").click();
  await expect(page.getByTestId("birakma-alani")).toBeVisible();
}

function kucukWav(sureSn = 2): Buffer {
  const sr = 16000;
  const n = sr * sureSn;
  const veri = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i += 1) {
    veri.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / sr) * 6000), i * 2);
  }
  const baslik = Buffer.alloc(44);
  baslik.write("RIFF", 0);
  baslik.writeUInt32LE(36 + veri.length, 4);
  baslik.write("WAVEfmt ", 8);
  baslik.writeUInt32LE(16, 16);
  baslik.writeUInt16LE(1, 20);
  baslik.writeUInt16LE(1, 22);
  baslik.writeUInt32LE(sr, 24);
  baslik.writeUInt32LE(sr * 2, 28);
  baslik.writeUInt16LE(2, 32);
  baslik.writeUInt16LE(16, 34);
  baslik.write("data", 36);
  baslik.writeUInt32LE(veri.length, 40);
  return Buffer.concat([baslik, veri]);
}

test.describe("Gerçek API ile uçtan uca", () => {
  test("yanlış şifre Türkçe hata gösterir, doğru şifre karşılamayı açar", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Erişim Şifresi").fill("yanlis-sifre");
    await page.getByTestId("giris-dugmesi").click();
    await expect(page.getByRole("alert")).toContainText(/şifre|doğrulanamadı|yanlış/i);
    await page.getByLabel("Erişim Şifresi").fill("demo-giris");
    await page.getByTestId("giris-dugmesi").click();
    await expect(page.getByTestId("birakma-alani")).toBeVisible();
  });

  test("oturum çerezi (HttpOnly) yeni sekmede geçerlidir; Kilitle sonrası yenilemede kilit kalır", async ({
    context,
    page,
  }) => {
    await girisYap(page);

    // Yeni sekme: sessionStorage boş, ama sunucu çerezi geçerli → kilit ekranı hiç gösterilmez
    const yeni = await context.newPage();
    await yeni.goto("/");
    await expect(yeni.getByTestId("birakma-alani")).toBeVisible();
    await expect(yeni.getByTestId("giris-dugmesi")).toHaveCount(0);

    // Kullanıcı kilitlerse (çerez silinemediğinden) yenileme de kilitli kalır
    await yeni.getByRole("button", { name: /Kilitle/i }).click();
    await expect(yeni.getByTestId("giris-dugmesi")).toBeVisible();
    await yeni.reload();
    await expect(yeni.getByTestId("giris-dugmesi")).toBeVisible();
    await yeni.close();
  });

  test("örnek ses → ilerleme → sonuç → ayrıntılar → teknik görünüm → Nasıl çalışır", async ({
    page,
  }) => {
    await girisYap(page);

    // Örnek listesi GET /api/ornekler'den gelir; referanslı olan işaretlidir
    await page.getByTestId("ornek-kayit-baglantisi").click();
    await expect(page.getByTestId("ornek-abjxc_tam")).toContainText("Referanslı");
    await expect(page.getByTestId("ornek-kisa_toplanti")).toBeVisible();
    await page.getByTestId("ornek-abjxc_tam").click();
    await expect(page.getByTestId("secili-dosya-adi")).toHaveText("abjxc_tam.wav");
    await page.getByTestId("analiz-et-dugmesi").click();

    // İlerleme: gerçek SSE aşamaları (kuyruk → okuma → vad → ses izleri → kümeleme)
    await expect(page).toHaveURL(/\/analiz\/[0-9a-f]{32}\/ilerleme/);
    await expect(page.getByTestId("hat-dugumu-okuma")).toBeVisible();
    await expect(page.getByTestId("hat-dugumu-kumeleme")).toBeVisible();
    await expect(page.getByTestId("vad-rozeti")).toBeVisible({ timeout: 15_000 });

    // Sonuç ekranı
    await expect(page).toHaveURL(/\/analiz\/[0-9a-f]{32}$/, { timeout: 30_000 });
    await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();
    await expect(page.getByTestId("ozet-cumlesi")).toContainText("2 kişi konuşuyor");
    await expect(page.getByTestId("renkli-dalga")).toBeVisible();
    await expect(page.getByTestId(/^konusmaci-kuresi-/)).toHaveCount(2);
    await expect(page.getByTestId("konusma-balonu").first()).toBeVisible();

    // Ses gerçek sunucudan Range ile gelir ve balona tıklayınca o andan çalar
    // (dalga eklentileri kendi içlerinde src'siz yardımcı <audio> öğeleri açabilir)
    const ses = page.locator('audio[src*="/ses"]');
    await expect(ses).toHaveCount(1);
    await page.getByTestId("konusma-balonu").nth(1).click();
    await expect
      .poll(() => ses.evaluate((a: HTMLAudioElement) => !a.paused && a.currentTime > 0), {
        timeout: 10_000,
      })
      .toBe(true);
    await page.keyboard.press("Space"); // duraklat

    // ---- Katman 2: ayrıntılar ----
    await page.getByTestId("ayrintilar-dugmesi").click();
    const ayrintilar = page.getByTestId("ayrintilar-alani");
    await expect(ayrintilar).toBeVisible();
    const tablo = ayrintilar.getByRole("table", { name: "Konuşma segmentleri" });
    await expect(tablo).toBeVisible();
    await expect(ayrintilar.getByTestId("segment-satiri").first()).toBeVisible();
    expect(await ayrintilar.getByTestId("segment-satiri").count()).toBeGreaterThanOrEqual(2);

    // Konuşmacı adı: sunucuya PATCH gider, özet cümlesi ve küreler güncellenir, sayfa yenilenince kalır
    await ayrintilar.getByRole("button", { name: /Konuşmacı 1 adını düzenle/ }).first().click();
    const adGirdisi = ayrintilar.getByLabel(/için yeni ad/);
    await adGirdisi.fill("Ayşe");
    await adGirdisi.press("Enter");
    await expect(page.getByTestId("ozet-cumlesi")).toContainText("Ayşe");
    const sonucAdresi = page.url();
    await page.reload();
    await expect(page.getByTestId("ozet-cumlesi")).toContainText("Ayşe");
    expect(page.url()).toBe(sonucAdresi);

    // İndirmeler: gerçek sunucudan RTTM/CSV/JSON (özel ad dışa aktarmaya yansır)
    await page.getByTestId("ayrintilar-dugmesi").click();
    const rttmBaglantisi = page.getByTestId("ayrintilar-alani").locator('a[href*="bicim=rttm"]');
    const [indirme] = await Promise.all([
      page.waitForEvent("download"),
      rttmBaglantisi.click(),
    ]);
    expect(indirme.suggestedFilename()).toMatch(/\.rttm$/);
    const rttm = await (await page.request.get(await rttmBaglantisi.getAttribute("href") as string)).text();
    expect(rttm).toContain("SPEAKER");
    expect(rttm).toContain("Ayşe");
    const csv = await page.request.get(
      (await page.getByTestId("ayrintilar-alani").locator('a[href*="bicim=csv"]').getAttribute("href")) as string
    );
    expect(csv.ok()).toBe(true);
    expect(await csv.text()).toContain("baslangic,bitis,sure,konusmaci_kod,konusmaci_ad");
    const json = await page.request.get(
      (await page.getByTestId("ayrintilar-alani").locator('a[href*="bicim=json"]').getAttribute("href")) as string
    );
    expect((await json.json()).ozet.konusmaci_sayisi).toBe(2);

    // Yeniden analiz: yalnızca kümeleme; konuşmacı sayısı 1'e zorlanır
    await page.getByLabel("Yeniden analiz konuşmacı sayısı").selectOption("1");
    await page.getByRole("button", { name: "Yeniden analiz et" }).click();
    await expect(page.getByTestId("ozet-cumlesi")).toContainText(/tek kişi|1 kişi/i, {
      timeout: 15_000,
    });
    await expect(page.getByTestId(/^konusmaci-kuresi-/)).toHaveCount(1);

    // ---- Katman 3: teknik görünüm ----
    await page.getByTestId("teknik-dugmesi").click();
    const teknik = page.getByTestId("teknik-gorunum");
    await expect(teknik).toBeVisible();
    await expect(teknik.getByRole("heading", { name: /Ölçümler sonucun doğruluğunu/ })).toBeVisible();
    await expect(teknik.getByText("DER", { exact: true }).first()).toBeVisible();
    await expect(teknik.getByText("SPEAKER").first()).toBeVisible();
    await expect(teknik.getByRole("grid", { name: /benzerlik ısı haritası/i })).toBeVisible();

    // ---- Nasıl çalışır? ----
    await page.getByRole("link", { name: /Nasıl çalışır/i }).first().click();
    await expect(page).toHaveURL(/\/nasil-calisir$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Neleri akılda tutmalı?" })).toBeVisible();
  });

  test("dosya yükleme gerçek API'de çalışır; boş dosya Türkçe hata verir", async ({ page }) => {
    await girisYap(page);

    await page.getByTestId("ses-dosya-girdi").setInputFiles({
      name: "bos.wav",
      mimeType: "audio/wav",
      buffer: Buffer.alloc(0),
    });
    await page.getByTestId("analiz-et-dugmesi").click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);

    await page.getByTestId("ses-dosya-girdi").setInputFiles({
      name: "toplanti.wav",
      mimeType: "audio/wav",
      buffer: kucukWav(),
    });
    await expect(page.getByTestId("secili-dosya-adi")).toHaveText("toplanti.wav");
    await page.getByTestId("analiz-et-dugmesi").click();
    await expect(page).toHaveURL(/\/analiz\/[0-9a-f]{32}$/, { timeout: 30_000 });
    await expect(page.getByTestId("ozet-cumlesi")).toBeVisible();
    await expect(page.getByText("toplanti.wav").first()).toBeVisible();
  });

  test("bilinmeyen analiz için Türkçe hata kartı gösterilir", async ({ page }) => {
    await girisYap(page);
    await page.goto("/analiz/00000000000000000000000000000000");
    await expect(page.getByTestId("sonuc-hata")).toBeVisible();
    await expect(page.getByTestId("sonuc-hata")).toContainText(/bulunamadı|açılamadı/i);
    await expect(page.getByRole("link", { name: /Yeni kayıt/ })).toBeVisible();
  });
});
