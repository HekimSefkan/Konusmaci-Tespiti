import type { Sonuc } from "@/api/sozlesme";

const VERITABANI = "konusmaci-tespiti-gecmis";
const MAGAZA = "analizler";
const EN_FAZLA_KAYIT = 30;
export const SES_KAYIT_ESIGI = 50 * 1024 * 1024;
export const GECMIS_GUNCELLENDI_OLAYI = "kt:gecmis-guncellendi";

export interface GecmisKaydi {
  id: string;
  tarih: number;
  sonuc: Sonuc;
  ses?: Blob;
}

function veritabaniAc(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const istek = indexedDB.open(VERITABANI, 1);
    istek.onupgradeneeded = () => {
      if (!istek.result.objectStoreNames.contains(MAGAZA)) {
        istek.result.createObjectStore(MAGAZA, { keyPath: "id" });
      }
    };
    istek.onsuccess = () => resolve(istek.result);
    istek.onerror = () => reject(istek.error);
  });
}

function degisikligiBildir(): void {
  window.dispatchEvent(new Event(GECMIS_GUNCELLENDI_OLAYI));
}

export async function gecmisKayitlariniGetir(): Promise<GecmisKaydi[]> {
  const db = await veritabaniAc();
  return new Promise((resolve, reject) => {
    const istek = db.transaction(MAGAZA, "readonly").objectStore(MAGAZA).getAll();
    istek.onsuccess = () =>
      resolve((istek.result as GecmisKaydi[]).sort((a, b) => b.tarih - a.tarih));
    istek.onerror = () => reject(istek.error);
    istek.transaction?.addEventListener("complete", () => db.close(), { once: true });
  });
}

export async function gecmisKaydiGetir(id: string): Promise<GecmisKaydi | undefined> {
  const db = await veritabaniAc();
  return new Promise((resolve, reject) => {
    const istek = db.transaction(MAGAZA, "readonly").objectStore(MAGAZA).get(id);
    istek.onsuccess = () => resolve(istek.result as GecmisKaydi | undefined);
    istek.onerror = () => reject(istek.error);
    istek.transaction?.addEventListener("complete", () => db.close(), { once: true });
  });
}

export async function gecmisKaydiKaydet(
  sonuc: Sonuc,
  ses?: Blob | null,
  tarih = Date.now()
): Promise<void> {
  const db = await veritabaniAc();
  await new Promise<void>((resolve, reject) => {
    const islem = db.transaction(MAGAZA, "readwrite");
    const magaza = islem.objectStore(MAGAZA);
    const tumKayitlar = magaza.getAll();
    tumKayitlar.onsuccess = () => {
      const onceki = (tumKayitlar.result as GecmisKaydi[]).find(
        (kayit) => kayit.id === sonuc.id
      );
      const sesKaydi = ses && ses.size < SES_KAYIT_ESIGI ? ses : onceki?.ses;
      magaza.put({
        id: sonuc.id,
        tarih,
        sonuc,
        ...(sesKaydi ? { ses: sesKaydi } : {}),
      } satisfies GecmisKaydi);
      const eskiler = (tumKayitlar.result as GecmisKaydi[])
        .filter((kayit) => kayit.id !== sonuc.id)
        .sort((a, b) => b.tarih - a.tarih)
        .slice(EN_FAZLA_KAYIT - 1);
      eskiler.forEach((kayit) => magaza.delete(kayit.id));
    };
    tumKayitlar.onerror = () => reject(tumKayitlar.error);
    islem.oncomplete = () => resolve();
    islem.onerror = () => reject(islem.error);
    islem.onabort = () => reject(islem.error);
  }).finally(() => db.close());
  degisikligiBildir();
}

export async function gecmisKaydiSil(id: string): Promise<void> {
  const db = await veritabaniAc();
  await new Promise<void>((resolve, reject) => {
    const islem = db.transaction(MAGAZA, "readwrite");
    islem.objectStore(MAGAZA).delete(id);
    islem.oncomplete = () => resolve();
    islem.onerror = () => reject(islem.error);
  }).finally(() => db.close());
  degisikligiBildir();
}

export async function tumGecmisiSil(): Promise<void> {
  const db = await veritabaniAc();
  await new Promise<void>((resolve, reject) => {
    const islem = db.transaction(MAGAZA, "readwrite");
    islem.objectStore(MAGAZA).clear();
    islem.oncomplete = () => resolve();
    islem.onerror = () => reject(islem.error);
  }).finally(() => db.close());
  degisikligiBildir();
}
