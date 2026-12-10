import { expect, test, type Page } from "@playwright/test";

async function girisYapVeSonucuAc(page: Page, analizKimligi: string) {
  await page.goto("/");
  await page.getByLabel("Erişim Şifresi").fill("demo-giris");
  await page.getByTestId("giris-dugmesi").click();
  await page.waitForSelector('[data-testid="birakma-alani"]');
  // Oturum sekmede kalır; sonuç ekranı doğrudan adresle de açılabilir
  await page.goto(`/analiz/${analizKimligi}`);
  await expect(page.getByTestId("sonuc-sahnesi")).toBeVisible();
  await expect(page.getByTestId("ozet-cumlesi")).toBeVisible();
}

const sesDurumu = (page: Page) =>
  page.evaluate(() => {
    const ses = document.querySelector("audio") as HTMLAudioElement | null;
    return ses
      ? { zaman: ses.currentTime, duraklatildi: ses.paused, sure: ses.duration }
      : null;
  });

test.describe("Sonuç ekranı", () => {
  test("sonuç açılır, ses kendiliğinden çalmaz; balona tıklayınca o andan çalar", async ({
    page,
  }) => {
    await girisYapVeSonucuAc(page, "ornek-sldwj");

    // İlk katman: kişi sayısı, kürelerle konuşma payı ve akış kaydırmadan önce gelir
    await expect(page.getByTestId("ozet-cumlesi")).toContainText("3 kişi konuşuyor");
    await expect(page.getByTestId("renkli-dalga")).toBeVisible();
    await expect(page.getByTestId(/^konusmaci-kuresi-/)).toHaveCount(3);
    await expect(page.getByTestId("konusma-akisi")).toBeVisible();

    // Ses asla kendiliğinden çalmaz
    await page.waitForTimeout(800);
    const baslangic = await sesDurumu(page);
    expect(baslangic?.duraklatildi).toBe(true);
    expect(baslangic?.zaman).toBe(0);

    // Üçüncü balona tıkla
    const balon = page.getByTestId("konusma-balonu").nth(2);
    const bas = Number(await balon.getAttribute("data-bas"));
    expect(bas).toBeGreaterThan(10);
    await balon.click();

    await expect
      .poll(async () => (await sesDurumu(page))?.duraklatildi, { timeout: 8_000 })
      .toBe(false);
    const sonra = await sesDurumu(page);
    expect(sonra!.zaman).toBeGreaterThanOrEqual(bas - 0.05);
    expect(sonra!.zaman).toBeLessThan(bas + 3);

    // Çalan balon vurgulanır
    await expect(balon).toHaveAttribute("data-aktif", "1");
    await expect(page.getByTestId("oynat-dugmesi")).toHaveAttribute("data-caliyor", "1");
  });

  test("Boşluk tuşu oynatıp duraklatır, hız seçilebilir", async ({ page }) => {
    await girisYapVeSonucuAc(page, "ornek-sldwj");

    await page.getByTestId("hiz-1.5").click();
    await page.mouse.click(5, 300); // odağı sayfa gövdesine ver
    await page.keyboard.press("Space");
    await expect
      .poll(async () => (await sesDurumu(page))?.duraklatildi, { timeout: 8_000 })
      .toBe(false);
    await page.keyboard.press("Space");
    await expect
      .poll(async () => (await sesDurumu(page))?.duraklatildi, { timeout: 8_000 })
      .toBe(true);
    const hiz = await page.evaluate(
      () => (document.querySelector("audio") as HTMLAudioElement).playbackRate
    );
    expect(hiz).toBe(1.5);
  });

  test("'Sesini dinle' o kişinin en uzun konuşmasını çalar", async ({ page }) => {
    await girisYapVeSonucuAc(page, "ornek-sldwj");
    const dugme = page.getByTestId(/^sesini-dinle-/).first();
    await dugme.click();
    await expect
      .poll(async () => (await sesDurumu(page))?.duraklatildi, { timeout: 8_000 })
      .toBe(false);
  });

  test("Ayrıntılar, Teknik görünüm ve İndir menüsü çalışır", async ({ page }) => {
    await girisYapVeSonucuAc(page, "ornek-sldwj");

    await page.getByTestId("ayrintilar-dugmesi").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#ayrintilar-alani")).toBeVisible();
    await expect(page.getByTestId("teknik-gorunum")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Konuşma bölümleri" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Konuşmacı değişimleri" })).toBeVisible();
    await expect(page.getByRole("link", { name: /RTTM/ })).toBeVisible();
    await page.getByTestId("teknik-dugmesi").click();
    await expect(page.locator("#teknik-alani")).toBeVisible();
    await expect(page.getByTestId("teknik-gorunum")).toContainText(
      "Aynı kişinin ses izleri bir arada toplanıyor"
    );
    await expect(page.getByRole("grid", { name: "Konuşmacılar arası benzerlik ısı haritası" })).toBeVisible();

    await page.getByTestId("indir-dugmesi").click();
    await expect(page.getByTestId("indir-rttm")).toBeVisible();
    await expect(page.getByTestId("indir-csv")).toBeVisible();
    await expect(page.getByTestId("indir-json")).toBeVisible();
  });

  test("başlık bağlantısı Nasıl çalışır hikâyesini açar", async ({ page }) => {
    await girisYapVeSonucuAc(page, "ornek-sldwj");
    await page.getByRole("link", { name: "Nasıl çalışır?" }).click();
    await expect(page.getByRole("heading", { name: "Nasıl çalışır?" })).toBeVisible();
    await expect(page.getByText("Neleri akılda tutmalı?")).toBeVisible();
  });

  test("30 dk / 8 kişi / 400 değişimli kayıt akıcı açılır ve yakınlaştırılabilir", async ({
    page,
  }) => {
    await girisYapVeSonucuAc(page, "ornek-30dk-panel");

    await expect(page.getByTestId(/^konusmaci-kuresi-/)).toHaveCount(8);
    // Sanal liste: yüzlerce söz olsa da DOM'da yalnızca görünenler vardır
    const cizilen = await page.getByTestId("konusma-balonu").count();
    expect(cizilen).toBeLessThan(40);
    await expect(page.getByTestId("dalga-minimap")).toBeVisible();

    await page.getByTestId("dalga-yakinlastir").click();
    await page.getByTestId("dalga-yakinlastir").click();
    await expect(page.getByTestId("renkli-dalga")).toBeVisible();
    await page.getByTestId("ayrintilar-dugmesi").click();
    await expect(page.getByTestId("segment-satiri").first()).toBeVisible();
    expect(await page.getByTestId("segment-satiri").count()).toBeLessThan(40);
  });

  test("hareket azaltma tercihinde sonuç eksiksiz görünür ve animasyonlar durur", async ({
    browser,
  }) => {
    const baglam = await browser.newContext({ reducedMotion: "reduce" });
    const sayfa = await baglam.newPage();
    await girisYapVeSonucuAc(sayfa, "ornek-luvfz");
    await expect(sayfa.getByTestId(/^konusmaci-kuresi-/)).toHaveCount(7);

    const animasyonlar = await sayfa.evaluate(() => {
      const ad = (sec: string) => {
        const el = document.querySelector(sec);
        return el ? getComputedStyle(el).animationName : "yok";
      };
      return {
        aurora: ad(".aurora-layer-a"),
        nefes: ad(".kure-nefes"),
        nabiz: getComputedStyle(document.querySelector('[data-testid="oynat-dugmesi"]')!, "::after")
          .animationName,
      };
    });
    expect(animasyonlar.aurora).toBe("none");
    expect(["none", "yok"]).toContain(animasyonlar.nefes);
    expect(animasyonlar.nabiz).toBe("none");
    await baglam.close();
  });

  test("mobilde çok konuşmacı alt alta dizilmez, yana kaydırılır (7 kişi)", async ({
    browser,
  }) => {
    const baglam = await browser.newContext({ viewport: { width: 375, height: 800 } });
    const sayfa = await baglam.newPage();
    await girisYapVeSonucuAc(sayfa, "ornek-luvfz");

    const liste = sayfa.getByTestId("kureler-listesi");
    await expect(sayfa.getByTestId(/^konusmaci-kuresi-/)).toHaveCount(7);
    await expect(sayfa.getByTestId("kaydirma-ipucu")).toBeVisible();

    const olcu = await liste.evaluate((el) => {
      const kartlar = Array.from(el.querySelectorAll('[data-testid^="konusmaci-kuresi-"]'));
      // Giriş animasyonu sırasında kartlar birkaç piksel kayık olabilir; aynı sıra = üst kenarlar yakın
      const ustler = kartlar.map((k) => k.getBoundingClientRect().top);
      return {
        kaydirilabilir: el.scrollWidth > el.clientWidth + 8,
        taskin: getComputedStyle(el).overflowX,
        dikeyFark: Math.max(...ustler) - Math.min(...ustler),
        sayfaTasmasi: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    });
    expect(olcu.kaydirilabilir).toBe(true);
    expect(olcu.taskin).toBe("auto");
    expect(olcu.dikeyFark).toBeLessThan(40); // tek sıra (alt alta olsaydı yüzlerce piksel)
    expect(olcu.sayfaTasmasi).toBe(false);

    // Son küreye kadar kaydırılabilir
    const son = sayfa.getByTestId(/^konusmaci-kuresi-/).last();
    await son.scrollIntoViewIfNeeded();
    await expect(son).toBeInViewport();
    await baglam.close();
  });
});
