import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { App } from "@/App";
import { server } from "@/mocks/server";

describe("Stüdyo iskelet akışı", () => {
  it("demo kilidinde hatalı şifreyi reddeder, geçerli şifreyle karşılama ekranını açar", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Açılışta sunucudaki oturum denetlenir; 401 gelince kilit ekranı açılır
    const sifreGirdi = await screen.findByLabelText("Erişim Şifresi");
    const girisDugmesi = screen.getByTestId("giris-dugmesi");

    await user.type(sifreGirdi, "yanlis");
    await user.click(girisDugmesi);

    expect(await screen.findByRole("alert")).toHaveTextContent(/doğrulanamadı/i);

    await user.clear(sifreGirdi);
    await user.type(sifreGirdi, "studyodemo");
    await user.click(girisDugmesi);

    expect(
      await screen.findByRole("heading", { name: /Kim, ne zaman konuştu\?/i })
    ).toBeInTheDocument();
  });

  it("dosya seçilince dalga ve süre anında görünür ve isteğe bağlı ayarlar açılır", async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem("kt_oturum_acik", "1");
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: /Kim, ne zaman konuştu\?/i })
    ).toBeInTheDocument();

    const dosyaGirdi = screen.getByTestId("ses-dosya-girdi") as HTMLInputElement;
    const sahteSes = new File([new Uint8Array(64_000)], "deneme_kayit.wav", {
      type: "audio/wav",
    });

    await user.upload(dosyaGirdi, sahteSes);

    await waitFor(() => {
      expect(screen.getByTestId("secili-dosya-adi")).toHaveTextContent(
        "deneme_kayit.wav"
      );
    });

    expect(screen.getByTestId("ses-dalga-tuvali")).toBeInTheDocument();
    expect(screen.getByTestId("secili-dosya-suresi")).toBeInTheDocument();
    expect(screen.getByTestId("analiz-et-dugmesi")).toBeEnabled();

    const ayarTetik = screen.getByTestId("istege-bagli-ayarlar-tetik");
    await user.click(ayarTetik);
    expect(screen.getByLabelText("Konuşmacı sayısı")).toBeInTheDocument();
    expect(screen.getByLabelText("Hassasiyet (eşik)")).toBeInTheDocument();
    expect(screen.getByLabelText("Referans RTTM")).toBeInTheDocument();
  });

  it("örnek kayıt seçilince önizleme yüklenir ve tema değiştirilebilir", async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem("kt_oturum_acik", "1");
    render(<App />);

    await user.click(screen.getByTestId("ornek-kayit-baglantisi"));
    // Örnek kayıt listesi GET /api/ornekler ile gelir
    await user.click(await screen.findByTestId("ornek-sldwj_000.0-090.0"));

    expect(screen.getByTestId("secili-dosya-adi")).toHaveTextContent(
      "sldwj_000.0-090.0.wav"
    );

    const temaDugmesi = screen.getByTestId("tema-degistir");
    expect(document.documentElement.dataset.theme).toBe("dark");
    await user.click(temaDugmesi);
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("bağlantıdan ekleme alanı paylaşım ipucunu gösterir ve HTTP bağlantı hatasını Türkçe verir", async () => {
    const user = userEvent.setup();
    server.use(
      http.post("/api/analizler", () =>
        HttpResponse.json(
          {
            hata: {
              kod: "BAGLANTI_GECERSIZ",
              mesaj: "Yalnızca HTTPS ses bağlantıları kabul edilir.",
            },
          },
          { status: 400 }
        )
      )
    );
    window.sessionStorage.setItem("kt_oturum_acik", "1");
    render(<App />);

    await screen.findByRole("heading", { name: /Kim, ne zaman konuştu\?/i });
    await user.click(screen.getByTestId("baglantidan-ekle-dugmesi"));
    expect(
      screen.getByText(/Bağlantıya sahip olan herkes/i)
    ).toBeInTheDocument();

    await user.type(
      screen.getByRole("textbox", { name: "Ses dosyası bağlantısı" }),
      "http://example.com/kayit.wav"
    );
    await user.click(screen.getByTestId("baglanti-analiz-dugmesi"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Yalnızca HTTPS ses bağlantıları kabul edilir."
    );
  });
});
