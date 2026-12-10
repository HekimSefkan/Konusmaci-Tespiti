import { useLocation, MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GecmisPaneli } from "@/components/studyo/GecmisPaneli";
import { ORNEK_SLDWJ } from "@/mocks/ornekVeriler";
import {
  gecmisKayitlariniGetir,
  gecmisKaydiGetir,
  gecmisKaydiKaydet,
  SES_KAYIT_ESIGI,
  type GecmisKaydi,
} from "./gecmis";

const kayitlar = new Map<string, GecmisKaydi>();

function istekYap<T>(sonuc: T, islem: FakeIslem) {
  const istek = {
    result: sonuc,
    error: null,
    onsuccess: null as (() => void) | null,
    onerror: null as (() => void) | null,
    transaction: islem,
  };
  queueMicrotask(() => istek.onsuccess?.());
  return istek;
}

class FakeIslem {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  private dinleyiciler = new Map<string, Array<() => void>>();

  addEventListener(tip: string, dinleyici: () => void) {
    const dinleyiciler = this.dinleyiciler.get(tip) ?? [];
    dinleyiciler.push(dinleyici);
    this.dinleyiciler.set(tip, dinleyiciler);
  }

  tamamla() {
    this.oncomplete?.();
    this.dinleyiciler.get("complete")?.forEach((dinleyici) => dinleyici());
  }

  objectStore() {
    return {
      getAll: () => {
        const istek = istekYap([...kayitlar.values()], this);
        queueMicrotask(() => setTimeout(() => this.tamamla(), 0));
        return istek;
      },
      get: (id: string) => istekYap(kayitlar.get(id), this),
      put: (kayit: GecmisKaydi) => {
        kayitlar.set(kayit.id, kayit);
        setTimeout(() => this.tamamla(), 0);
      },
      delete: (id: string) => {
        kayitlar.delete(id);
        setTimeout(() => this.tamamla(), 0);
      },
      clear: () => {
        kayitlar.clear();
        setTimeout(() => this.tamamla(), 0);
      },
    };
  }
}

function sahteIndexedDB() {
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: vi.fn(),
    transaction: () => new FakeIslem(),
    close: vi.fn(),
  };
  return {
    open: () => {
      const request = {
        result: db,
        error: null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      queueMicrotask(() => {
        request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}

function Konum() {
  const location = useLocation();
  return <output data-testid="gecmis-konumu">{location.pathname + location.search}</output>;
}

beforeEach(() => {
  kayitlar.clear();
  vi.stubGlobal("indexedDB", sahteIndexedDB());
});

describe("Tarayıcı analiz geçmişi", () => {
  it("kayıt ekler, ses boyutu sınırını uygular ve en fazla 30 kayıt tutar", async () => {
    for (let index = 0; index < 31; index += 1) {
      await gecmisKaydiKaydet(
        { ...ORNEK_SLDWJ, id: `kayit-${index}` },
        null,
        index
      );
    }

    const tumKayitlar = await gecmisKayitlariniGetir();
    expect(tumKayitlar).toHaveLength(30);
    expect(tumKayitlar[0].id).toBe("kayit-30");
    expect(tumKayitlar.some((kayit) => kayit.id === "kayit-0")).toBe(false);

    await gecmisKaydiKaydet(
      { ...ORNEK_SLDWJ, id: "sesli-kayit" },
      new Blob(["audio"])
    );
    expect((await gecmisKaydiGetir("sesli-kayit"))?.ses?.size).toBe(5);

    const buyukSes = { size: SES_KAYIT_ESIGI + 1 } as Blob;
    await gecmisKaydiKaydet({ ...ORNEK_SLDWJ, id: "buyuk-ses" }, buyukSes);
    expect((await gecmisKaydiGetir("buyuk-ses"))?.ses).toBeUndefined();
    const esikSes = { size: SES_KAYIT_ESIGI } as Blob;
    await gecmisKaydiKaydet({ ...ORNEK_SLDWJ, id: "esikteki-ses" }, esikSes);
    expect((await gecmisKaydiGetir("esikteki-ses"))?.ses).toBeUndefined();
  });

  it("panelden kaydı açar ve tek bir kaydı siler", async () => {
    await gecmisKaydiKaydet(ORNEK_SLDWJ, new Blob(["audio"]));
    render(
      <MemoryRouter>
        <GecmisPaneli />
        <Konum />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByTestId("gecmis-dugmesi"));
    const kart = await screen.findByTestId("gecmis-kaydi");
    fireEvent.click(within(kart).getByTestId("gecmis-kaydi-ac"));
    expect(screen.getByTestId("gecmis-konumu")).toHaveTextContent(
      `/analiz/${ORNEK_SLDWJ.id}?yerel=1`
    );

    fireEvent.click(screen.getByTestId("gecmis-dugmesi"));
    const acikKart = await screen.findByTestId("gecmis-kaydi");
    fireEvent.click(
      within(acikKart).getByRole("button", {
        name: `${ORNEK_SLDWJ.dosya_adi} kaydını sil`,
      })
    );
    await waitFor(() => expect(kayitlar.has(ORNEK_SLDWJ.id)).toBe(false));
  });
});
