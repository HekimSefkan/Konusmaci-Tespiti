import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webKok = path.resolve(__dirname, "..");
const ciktiDizin = path.join(webKok, "ekran-goruntuleri");
const videoDizin = process.env.VIDEO_CIKTI_DIZIN
  ? path.resolve(process.env.VIDEO_CIKTI_DIZIN)
  : path.join(webKok, "test-results", "video");

fs.mkdirSync(ciktiDizin, { recursive: true });
fs.mkdirSync(videoDizin, { recursive: true });

const TABAN_URL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:4173";
const GENISLIKLER = [
  { width: 1440, height: 900, etiket: "1440" },
  { width: 1024, height: 768, etiket: "1024" },
  { width: 768, height: 900, etiket: "768" },
  { width: 390, height: 844, etiket: "390" },
];

async function yatayTasmaVeCakismaKontrolu(page, etiket) {
  const kontrol = await page.evaluate(() => {
    const tasma =
      document.documentElement.scrollWidth > window.innerWidth + 1;

    const dugmeler = Array.from(
      document.querySelectorAll("header a, header button")
    ).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        etiket: el.textContent?.trim() || el.getAttribute("aria-label") || "og",
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    });

    const cakismalar = [];
    for (let i = 0; i < dugmeler.length; i += 1) {
      for (let j = i + 1; j < dugmeler.length; j += 1) {
        const a = dugmeler[i];
        const b = dugmeler[j];
        if (a.width === 0 || b.width === 0) continue;
        const xCakisiyor = a.left < b.right - 1 && a.right > b.left + 1;
        const yCakisiyor = a.top < b.bottom - 1 && a.bottom > b.top + 1;
        if (xCakisiyor && yCakisiyor) {
          cakismalar.push(`${a.etiket} <-> ${b.etiket}`);
        }
      }
    }

    return {
      tasma,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      cakismalar,
    };
  });

  if (kontrol.tasma) {
    throw new Error(
      `Yatay kaydırma tespit edildi (${etiket}): scrollWidth=${kontrol.scrollWidth}, innerWidth=${kontrol.innerWidth}`
    );
  }
  if (kontrol.cakismalar.length > 0) {
    throw new Error(
      `Üst üste binen öğe tespit edildi (${etiket}): ${kontrol.cakismalar.join(", ")}`
    );
  }
}

async function temaAyarla(page, hedefTema) {
  const suAnki = await page.evaluate(
    () => document.documentElement.dataset.theme
  );
  if (suAnki !== hedefTema) {
    await page.getByTestId("tema-degistir").click();
    await page.waitForTimeout(320);
  }
}

async function calistir() {
  const browser = await chromium.launch();

  try {
    // 1. Görsel doğrulama ve 4 genişlik x 2 tema ekran görüntüleri
    for (const boyut of GENISLIKLER) {
      const context = await browser.newContext({
        viewport: { width: boyut.width, height: boyut.height },
      });
      const page = await context.newPage();

      await page.goto(TABAN_URL);
      await page.waitForSelector('[data-testid="giris-dugmesi"]');

      if (boyut.etiket === "1440") {
        await yatayTasmaVeCakismaKontrolu(page, `kilit-${boyut.etiket}-dark`);
        await page.screenshot({
          path: path.join(ciktiDizin, `kilit-${boyut.etiket}-dark.png`),
        });
      }

      // Giriş yap
      await page.getByLabel("Erişim Şifresi").fill("demo-giris");
      await page.getByTestId("giris-dugmesi").click();
      await page.waitForSelector('[data-testid="birakma-alani"]');
      await page.waitForTimeout(350);

      for (const tema of ["dark", "light"]) {
        await temaAyarla(page, tema);
        await yatayTasmaVeCakismaKontrolu(
          page,
          `karsilama-${boyut.etiket}-${tema}`
        );
        await page.screenshot({
          path: path.join(
            ciktiDizin,
            `karsilama-${boyut.etiket}-${tema}.png`
          ),
        });
      }

      // 1440 ve 390 için örnek yüklenmiş önizleme görüntüsü al
      if (boyut.etiket === "1440" || boyut.etiket === "390") {
        await temaAyarla(page, "dark");
        await page.getByTestId("ornek-kayit-baglantisi").click();
        await page.getByTestId("ornek-ornek-sldwj").click();
        await page.waitForSelector('[data-testid="ses-dalga-tuvali"]');
        await page.waitForTimeout(250);
        await yatayTasmaVeCakismaKontrolu(
          page,
          `onizleme-${boyut.etiket}-dark`
        );
        await page.screenshot({
          path: path.join(ciktiDizin, `onizleme-${boyut.etiket}-dark.png`),
        });
      }

      await context.close();
    }

    // 2. Yükleme -> İlerleme -> Tamam ekran kaydı (video) + ilerleme görüntüleri
    const videoContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordVideo: {
        dir: videoDizin,
        size: { width: 1280, height: 720 },
      },
    });
    const videoPage = await videoContext.newPage();

    await videoPage.goto(TABAN_URL);
    await videoPage.getByLabel("Erişim Şifresi").fill("demo-giris");
    await videoPage.getByTestId("giris-dugmesi").click();
    await videoPage.waitForSelector('[data-testid="birakma-alani"]');
    await videoPage.waitForTimeout(600);

    await videoPage.getByTestId("ornek-kayit-baglantisi").click();
    await videoPage.waitForTimeout(250);
    await videoPage.getByTestId("ornek-ornek-sldwj").click();
    await videoPage.waitForSelector('[data-testid="ses-dalga-tuvali"]');
    await videoPage.waitForTimeout(450);

    await videoPage.getByTestId("analiz-et-dugmesi").click();
    await videoPage.waitForSelector('[data-testid="hat-dugumu-okuma"]');

    // Ses izleri aşaması aktifken (yüzde görünürken) ilerleme ekran görüntüsü
    await videoPage.waitForSelector('[data-testid="oznitelik-yuzde"]', {
      timeout: 10_000,
    });
    await videoPage.waitForTimeout(350);
    await yatayTasmaVeCakismaKontrolu(videoPage, "ilerleme-1440-dark");
    await videoPage.screenshot({
      path: path.join(ciktiDizin, "ilerleme-1440-dark.png"),
    });

    await videoPage.waitForSelector('[data-testid="sonuc-yer-tutucu"]', {
      timeout: 12_000,
    });
    await videoPage.waitForTimeout(500);

    const videoNesnesi = videoPage.video();
    await videoContext.close();

    if (videoNesnesi) {
      const hamVideo = await videoNesnesi.path();
      const hedefVideo = path.join(videoDizin, "yukleme-ilerleme-kaydi.webm");
      if (hamVideo !== hedefVideo) {
        fs.copyFileSync(hamVideo, hedefVideo);
      }
      console.log(`Ekran kaydi hazir: ${hedefVideo}`);
    }

    // 390 px mobilde ilerleme ekran görüntüsü (açık tema)
    const mobilContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const mobilPage = await mobilContext.newPage();
    await mobilPage.goto(TABAN_URL);
    await mobilPage.getByLabel("Erişim Şifresi").fill("demo-giris");
    await mobilPage.getByTestId("giris-dugmesi").click();
    await temaAyarla(mobilPage, "light");
    await mobilPage.getByTestId("ornek-kayit-baglantisi").click();
    await mobilPage.getByTestId("ornek-ornek-sldwj").click();
    await mobilPage.getByTestId("analiz-et-dugmesi").click();
    await mobilPage.waitForSelector('[data-testid="vad-rozeti"]', {
      timeout: 10_000,
    });
    await yatayTasmaVeCakismaKontrolu(mobilPage, "ilerleme-390-light");
    await mobilPage.screenshot({
      path: path.join(ciktiDizin, "ilerleme-390-light.png"),
    });
    await mobilContext.close();

    console.log(`Tum ekran goruntuleri alindi: ${ciktiDizin}`);
  } finally {
    await browser.close();
  }
}

calistir().catch((err) => {
  console.error(err);
  process.exit(1);
});
