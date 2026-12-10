/**
 * Birleştirme turu ekran görüntüleri: 375 px (mobil) ve 1440 px (masaüstü).
 *
 * İki akış:
 *  - "gercek":   gerçek FastAPI'ye (sahte hat) karşı tam yol; KT_GERCEK_URL (varsayılan 127.0.0.1:7861)
 *  - "kalabalik": MSW'li geliştirme sunucusunda 7 konuşmacılı örnek; KT_MSW_URL (varsayılan 127.0.0.1:4173)
 *
 * Her görüntüde yatay taşma ve kaydırma kabı dışında görünüm genişliğini aşan öğeler aranır;
 * sorun bulunursa betik hata ile biter. Görüntüler web/ekran-goruntuleri/ altına yazılır.
 *
 * Kullanım: node scripts/birlesme_yakala.mjs [gercek|kalabalik|hepsi]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cikti = path.resolve(__dirname, "..", "ekran-goruntuleri");
fs.mkdirSync(cikti, { recursive: true });

const GERCEK = process.env.KT_GERCEK_URL || "http://127.0.0.1:7861";
const MSW = process.env.KT_MSW_URL || "http://127.0.0.1:4173";
const BOYUTLAR = [
  { width: 375, height: 800, etiket: "375" },
  { width: 1440, height: 900, etiket: "1440" },
];

async function duzenKontrolu(page, ad) {
  const sorunlar = await page.evaluate(() => {
    const sorunlar = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      sorunlar.push(
        `sayfa yatay taşıyor: ${document.documentElement.scrollWidth} > ${window.innerWidth}`
      );
    }
    const kaydirmaKabinda = (el) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if ((o === "auto" || o === "scroll") && p.scrollWidth > p.clientWidth) return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll("main *, header *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (getComputedStyle(el).position === "fixed") continue;
      if (el.closest(".kure-hale, [aria-hidden='true'], canvas, .aurora-layer-a, .aurora-layer-b")) {
        continue;
      }
      if ((r.right > window.innerWidth + 1 || r.left < -1) && !kaydirmaKabinda(el)) {
        sorunlar.push(
          `<${el.tagName.toLowerCase()} ${el.getAttribute("data-testid") ?? el.className.toString().slice(0, 40)}> görünüm dışında`
        );
        if (sorunlar.length > 5) break;
      }
    }
    // Kardeş kartlar üst üste binmemeli
    const kartlar = Array.from(document.querySelectorAll("main .glass-card")).filter(
      (el) => !el.parentElement?.closest(".glass-card")
    );
    for (let i = 0; i < kartlar.length; i += 1) {
      for (let j = i + 1; j < kartlar.length; j += 1) {
        const a = kartlar[i].getBoundingClientRect();
        const b = kartlar[j].getBoundingClientRect();
        if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
          sorunlar.push(`kartlar çakışıyor: #${i} <-> #${j}`);
        }
      }
    }
    return sorunlar;
  });
  if (sorunlar.length) throw new Error(`Düzen sorunu (${ad}):\n- ${sorunlar.join("\n- ")}`);
}

async function yakala(page, ad, tamSayfa = true) {
  await page.waitForTimeout(700);
  await duzenKontrolu(page, ad);
  const dosya = path.join(cikti, `birlesme-${ad}.png`);
  await page.screenshot({ path: dosya, fullPage: tamSayfa });
  console.log("yazıldı:", path.relative(path.resolve(__dirname, ".."), dosya));
}

async function gercekAkis(browser, boyut) {
  const ctx = await browser.newContext({ viewport: boyut });
  const page = await ctx.newPage();
  await page.goto(GERCEK);
  await page.getByTestId("giris-dugmesi").waitFor();
  await yakala(page, `${boyut.etiket}-1-kilit`);
  await page.getByLabel("Erişim Şifresi").fill("demo-giris");
  await page.getByTestId("giris-dugmesi").click();
  await page.getByTestId("birakma-alani").waitFor();
  await page.getByTestId("ornek-kayit-baglantisi").click();
  await page.getByTestId("ornek-abjxc_tam").waitFor();
  await yakala(page, `${boyut.etiket}-2-karsilama`);
  await page.getByTestId("ornek-abjxc_tam").click();
  await page.getByTestId("analiz-et-dugmesi").click();
  await page.waitForURL(/\/ilerleme$/);
  await page.getByTestId("vad-rozeti").waitFor({ timeout: 20_000 }).catch(() => undefined);
  await yakala(page, `${boyut.etiket}-3-ilerleme`);
  await page.getByTestId("sonuc-sahnesi").waitFor({ timeout: 40_000 });
  await page.waitForTimeout(3300);
  await yakala(page, `${boyut.etiket}-4-sonuc`);
  await page.getByTestId("ayrintilar-dugmesi").click();
  await page.locator("#ayrintilar-alani").waitFor();
  await page.waitForTimeout(600);
  await yakala(page, `${boyut.etiket}-5-ayrintilar`);
  await page.getByTestId("teknik-dugmesi").click();
  await page.getByTestId("teknik-gorunum").waitFor();
  await page.waitForTimeout(600);
  await yakala(page, `${boyut.etiket}-6-teknik`);
  await page.goto(`${GERCEK}/nasil-calisir`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await yakala(page, `${boyut.etiket}-7-nasil-calisir`);
  await page.goto(`${GERCEK}/analiz/${"0".repeat(32)}`);
  await page.getByTestId("sonuc-hata").waitFor();
  await yakala(page, `${boyut.etiket}-8-hata`, false);
  await ctx.close();
}

async function kalabalikAkis(browser, boyut) {
  const ctx = await browser.newContext({ viewport: boyut });
  const page = await ctx.newPage();
  await page.goto(MSW);
  await page.getByLabel("Erişim Şifresi").fill("demo-giris");
  await page.getByTestId("giris-dugmesi").click();
  await page.getByTestId("birakma-alani").waitFor();
  await page.goto(`${MSW}/analiz/ornek-luvfz`);
  await page.getByTestId("sonuc-sahnesi").waitFor({ timeout: 20_000 });
  await page.waitForTimeout(3300);
  await yakala(page, `${boyut.etiket}-9-yedi-konusmaci`);
  await ctx.close();
}

const mod = process.argv[2] || "hepsi";
const tarayici = await chromium.launch();
try {
  for (const boyut of BOYUTLAR) {
    if (mod === "gercek" || mod === "hepsi") await gercekAkis(tarayici, boyut);
    if (mod === "kalabalik" || mod === "hepsi") await kalabalikAkis(tarayici, boyut);
  }
} finally {
  await tarayici.close();
}
