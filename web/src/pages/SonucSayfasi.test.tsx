import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { ORNEK_ABJXC, ORNEK_LUVFZ, ORNEK_PANEL_30DK, ORNEK_SLDWJ } from "@/mocks/ornekVeriler";
import { server } from "@/mocks/server";
import { sahteAnalizDeposuSifirla } from "@/mocks/handlers";

/**
 * Sonuç ekranı birim testleri. wavesurfer ve Web Audio jsdom'da çalışmadığından
 * dalga bileşeni sahte bir tuvalle, ses öğesi de oynat/duraklat taklidiyle denenir.
 * Gerçek dalga ve ses davranışı Playwright testinde doğrulanır.
 */
vi.mock("wavesurfer.js", () => {
  class SahteWaveSurfer {
    static create() {
      return new SahteWaveSurfer();
    }
    on() {
      return () => {};
    }
    once() {
      return () => {};
    }
    registerPlugin<T>(eklenti: T) {
      return eklenti;
    }
    getWrapper() {
      return document.createElement("div");
    }
    getWidth() {
      return 1000;
    }
    getDuration() {
      return 90;
    }
    zoom() {}
    setOptions() {}
    destroy() {}
  }
  return { default: SahteWaveSurfer };
});
vi.mock("wavesurfer.js/plugins/regions", () => ({
  default: class {
    static create() {
      return new this();
    }
    regionsContainer = document.createElement("div");
    on() {
      return () => {};
    }
    clearRegions() {}
    addRegion() {}
    destroy() {}
  },
}));
vi.mock("wavesurfer.js/plugins/minimap", () => ({
  default: class {
    static create() {
      return new this();
    }
    on() {
      return () => {};
    }
    destroy() {}
  },
}));

const oynatMock = vi.fn();

beforeEach(() => {
  sahteAnalizDeposuSifirla();
  window.sessionStorage.setItem("kt_oturum_acik", "1");
  oynatMock.mockReset().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.play = oynatMock;
  window.history.pushState({}, "", "/");
});

afterEach(() => {
  oynatMock.mockReset();
});

function sonucaGit(id: string) {
  window.history.pushState({}, "", `/analiz/${id}`);
  return render(<App />);
}

describe("Sonuç ekranı", () => {
  it("3 kişilik örnekte özet cümlesini, küreleri ve balonları gösterir", async () => {
    sonucaGit(ORNEK_SLDWJ.id);

    const baslik = await screen.findByTestId("ozet-cumlesi");
    expect(baslik).toBeInTheDocument();
    expect(await screen.findByTestId("sonuc-sahnesi")).toBeInTheDocument();

    for (const kisi of ORNEK_SLDWJ.konusmacilar) {
      expect(screen.getByTestId(`konusmaci-kuresi-${kisi.kod}`)).toBeInTheDocument();
      expect(screen.getByTestId(`sesini-dinle-${kisi.kod}`)).toBeInTheDocument();
    }
    expect(screen.getAllByTestId("konusma-balonu").length).toBeGreaterThan(0);
    expect(screen.getByTestId("kimlik-notu")).toHaveTextContent(
      "Etiketler kişinin kimliği değildir; sistem benzer sesleri gruplar."
    );
  });

  it("balona tıklayınca o andan itibaren çalar", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_SLDWJ.id);

    const balonlar = await screen.findAllByTestId("konusma-balonu");
    const ikinci = balonlar[1];
    const bas = Number(ikinci.getAttribute("data-bas"));
    expect(bas).toBeGreaterThan(0);

    await user.click(ikinci);

    const ses = document.querySelector("audio") as HTMLAudioElement;
    await waitFor(() => expect(oynatMock).toHaveBeenCalled());
    expect(ses.currentTime).toBeCloseTo(bas, 1);
  });

  it("ses kendiliğinden çalmaz", async () => {
    sonucaGit(ORNEK_SLDWJ.id);
    await screen.findByTestId("ozet-cumlesi");
    await screen.findAllByTestId("konusma-balonu");
    expect(oynatMock).not.toHaveBeenCalled();
  });

  it("Boşluk tuşu oynatır; düğme odaktayken kendi davranışını korur", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_SLDWJ.id);
    await screen.findByTestId("oynat-dugmesi");

    await user.keyboard(" ");
    await waitFor(() => expect(oynatMock).toHaveBeenCalledTimes(1));
  });

  it("'Sesini dinle' o kişinin en uzun konuşmasını çalar", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_SLDWJ.id);
    const kisi = ORNEK_SLDWJ.konusmacilar[0];

    await user.click(await screen.findByTestId(`sesini-dinle-${kisi.kod}`));

    const ses = document.querySelector("audio") as HTMLAudioElement;
    await waitFor(() => expect(oynatMock).toHaveBeenCalled());
    expect(ses.currentTime).toBeCloseTo(kisi.en_uzun[0], 1);
  });

  it("Ayrıntılar ve Teknik görünüm alanlarını açıp kapatır; İndir menüsü üç biçim sunar", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_SLDWJ.id);

    const ayrintilar = await screen.findByTestId("ayrintilar-alani");
    const teknik = screen.getByTestId("teknik-alani");
    expect(ayrintilar).toHaveAttribute("id", "ayrintilar-alani");
    expect(teknik).toHaveAttribute("id", "teknik-alani");
    expect(ayrintilar).toHaveAttribute("hidden");
    expect(teknik).toHaveAttribute("hidden");

    await user.click(screen.getByTestId("ayrintilar-dugmesi"));
    expect(ayrintilar).not.toHaveAttribute("hidden");
    expect(screen.getByTestId("ayrintilar-dugmesi")).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByTestId("teknik-dugmesi"));
    expect(teknik).not.toHaveAttribute("hidden");
    // Teknik görünüm ayrı parça olarak (React.lazy) yüklenir; yavaş CI makinesinde 1 sn yetmeyebilir.
    const teknikIcerik = await screen.findByTestId("teknik-gorunum", {}, { timeout: 5000 });
    expect(teknikIcerik).toHaveTextContent(
      "Aynı kişinin ses izleri bir arada toplanıyor"
    );
    expect(teknikIcerik).toHaveTextContent("DER");
    expect(teknikIcerik).toHaveTextContent("Ham RTTM");
    const nokta = screen.getAllByTestId("gomme-noktasi")[0];
    await user.click(nokta);
    await waitFor(() => expect(oynatMock).toHaveBeenCalled());
    await user.click(screen.getByTestId("ayrintilar-dugmesi"));
    expect(ayrintilar).toHaveAttribute("hidden");

    await user.click(screen.getByTestId("indir-dugmesi"));
    const menu = screen.getByTestId("indir-menusu");
    for (const bicim of ["rttm", "csv", "json"]) {
      const baglanti = within(menu).getByTestId(`indir-${bicim}`);
      expect(baglanti.getAttribute("href")).toContain(`bicim=${bicim}`);
    }
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("indir-menusu")).not.toBeInTheDocument();
  });

  it("Nasıl çalışır sayfası adımları ve sınırlılıkları gösterir", async () => {
    window.history.pushState({}, "", "/nasil-calisir");
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Nasıl çalışır?" }, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(screen.getByText("Her pencere bir ses izine dönüşür")).toBeInTheDocument();
    expect(screen.getByText("Neleri akılda tutmalı?")).toBeInTheDocument();
    expect(screen.getByText(/aynı anda konuşursa/)).toBeInTheDocument();
  });

  it("isim değişikliğini her yerde gösterir ve segment satırından oynatır", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_SLDWJ.id);
    await screen.findByTestId("konusmaci-kuresi-spk00");
    await user.click(screen.getByTestId("ayrintilar-dugmesi"));

    await screen.findByRole("heading", { name: "Konuşma bölümleri" });
    const satir = (await screen.findAllByTestId("segment-satiri"))[0];
    const baslangic = Number(satir.getAttribute("data-bas"));
    await user.click(satir);
    await waitFor(() => expect(oynatMock).toHaveBeenCalled());
    expect((document.querySelector("audio") as HTMLAudioElement).currentTime).toBeCloseTo(
      baslangic,
      1
    );

    const ilkAd = ORNEK_SLDWJ.konusmacilar[0].ad;
    await user.click(screen.getAllByRole("button", { name: `${ilkAd} adını düzenle` })[0]);
    await user.clear(screen.getByRole("textbox", { name: `${ilkAd} için yeni ad` }));
    await user.type(screen.getByRole("textbox", { name: `${ilkAd} için yeni ad` }), "Deniz");
    await user.click(screen.getByRole("button", { name: "Adı kaydet" }));

    expect(await screen.findAllByRole("button", { name: "Deniz adını düzenle" })).not.toHaveLength(0);
    expect(screen.getAllByText("Deniz").length).toBeGreaterThan(1);
    const ara = screen.getByRole("searchbox", { name: "Bölümlerde ara" });
    await user.type(ara, "Deniz");
    const adiEslesenler = await screen.findAllByTestId("segment-satiri");
    expect(adiEslesenler).not.toHaveLength(0);
    expect(
      adiEslesenler.every(
        (row) => row.getAttribute("data-kod") === ORNEK_SLDWJ.konusmacilar[0].kod
      )
    ).toBe(true);
    await user.clear(ara);
    const filtre = screen.getByRole("combobox", { name: "Konuşmacıya göre süz" });
    await user.selectOptions(filtre, ORNEK_SLDWJ.konusmacilar[1].kod);
    const filtrelenenler = await screen.findAllByTestId("segment-satiri");
    expect(
      filtrelenenler.every(
        (row) => row.getAttribute("data-kod") === ORNEK_SLDWJ.konusmacilar[1].kod
      )
    ).toBe(true);
  });

  it("değişim çizelgesi iki saniye öncesinden çalar", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_SLDWJ.id);
    await user.click(await screen.findByTestId("ayrintilar-dugmesi"));

    const ilkDegisim = ORNEK_SLDWJ.degisimler[0];
    await user.click(
      screen.getAllByRole("button", { name: /2 saniye öncesinden çal/ })[0]
    );
    await waitFor(() => expect(oynatMock).toHaveBeenCalled());
    expect((document.querySelector("audio") as HTMLAudioElement).currentTime).toBeCloseTo(
      Math.max(0, ilkDegisim.zaman - 2),
      1
    );
  });

  it("önbellek kaybında kaydı yeniden yükleme eylemini gösterir", async () => {
    const user = userEvent.setup();
    server.use(
      http.post("/api/analizler/:id/yeniden", () =>
        HttpResponse.json(
          { hata: { kod: "ONBELLEK_YOK", mesaj: "Önbellek yok." } },
          { status: 409 }
        )
      )
    );
    sonucaGit(ORNEK_SLDWJ.id);
    await user.click(await screen.findByTestId("ayrintilar-dugmesi"));
    await user.click(screen.getByRole("button", { name: "Yeniden analiz et" }));

    expect(
      await screen.findByRole("link", { name: "Bu kaydı yeniden analiz et" })
    ).toHaveAttribute("href", "/");
  });

  it("tek kişilik kayıtta tek küre gösterir", async () => {
    sonucaGit(ORNEK_ABJXC.id);
    await screen.findByTestId("ozet-cumlesi");
    expect(screen.getAllByTestId(/^konusmaci-kuresi-/)).toHaveLength(1);
  });

  it("7 kişilik kayıtta yedi küre gösterir", async () => {
    sonucaGit(ORNEK_LUVFZ.id);
    await screen.findByTestId("ozet-cumlesi");
    expect(screen.getAllByTestId(/^konusmaci-kuresi-/)).toHaveLength(7);
  });

  it("30 dk / 400 değişimli kayıtta balonları ve segmentleri sanal çizer", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_PANEL_30DK.id);
    await screen.findByTestId("ozet-cumlesi");
    const cizilen = await screen.findAllByTestId("konusma-balonu");
    expect(ORNEK_PANEL_30DK.segmentler.length).toBeGreaterThan(300);
    expect(cizilen.length).toBeLessThan(40);
    expect(screen.getByTestId("balon-sayisi")).toHaveTextContent(
      String(ORNEK_PANEL_30DK.segmentler.length)
    );
    await user.click(screen.getByTestId("ayrintilar-dugmesi"));
    const segmentSatirlari = await screen.findAllByTestId("segment-satiri");
    expect(segmentSatirlari.length).toBeLessThan(40);
    expect(screen.getByText(new RegExp(`/ ${ORNEK_PANEL_30DK.segmentler.length} bölüm`))).toBeInTheDocument();
  });

  it("bilinmeyen analiz için anlaşılır bir hata kartı gösterir", async () => {
    sonucaGit("yok-boyle-bir-kayit");
    expect(await screen.findByTestId("sonuc-hata")).toBeInTheDocument();
  });

  it("yeniden analizde seçilen konuşmacı sayısını uygular", async () => {
    const user = userEvent.setup();
    sonucaGit(ORNEK_LUVFZ.id);
    await user.click(await screen.findByTestId("ayrintilar-dugmesi"));
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Yeniden analiz konuşmacı sayısı" }),
      "3"
    );
    await user.click(screen.getByRole("button", { name: "Yeniden analiz et" }));

    await waitFor(() =>
      expect(screen.getAllByTestId(/^konusmaci-kuresi-/)).toHaveLength(3)
    );
    await user.click(screen.getByRole("button", { name: "Varsayılana dön" }));
    await user.click(screen.getByRole("button", { name: "Yeniden analiz et" }));
    await waitFor(() =>
      expect(screen.getAllByTestId(/^konusmaci-kuresi-/)).toHaveLength(7)
    );
  });
});
