import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { App } from "@/App";
import { ornekleriGetir } from "@/api/istemci";
import { server } from "@/mocks/server";

describe("Oturum denetimi (gerçek API'deki demo kilidi davranışı)", () => {
  it("sunucuda demo kilidi kapalıysa kilit ekranı hiç gösterilmez", async () => {
    server.use(http.get("/api/ornekler", () => HttpResponse.json([])));
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: /Kim, ne zaman konuştu\?/i })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("giris-dugmesi")).not.toBeInTheDocument();
  });

  it("oturum yokken (401) kilit ekranı açılır", async () => {
    render(<App />);
    expect(await screen.findByTestId("giris-dugmesi")).toBeInTheDocument();
  });

  it("oturum açıkken gelen 401 YETKISIZ kullanıcıyı kilit ekranına döndürür", async () => {
    window.sessionStorage.setItem("kt_oturum_acik", "1");
    render(<App />);
    await screen.findByRole("heading", { name: /Kim, ne zaman konuştu\?/i });

    server.use(
      http.get("/api/ornekler", () =>
        HttpResponse.json(
          { hata: { kod: "YETKISIZ", mesaj: "Bu işlem için önce giriş yapmalısınız." } },
          { status: 401 }
        )
      )
    );
    await expect(ornekleriGetir()).rejects.toMatchObject({ durum: 401 });
    expect(await screen.findByTestId("giris-dugmesi")).toBeInTheDocument();
    expect(window.sessionStorage.getItem("kt_oturum_acik")).toBeNull();
  });

  it("Kilitle sonrası sunucu çerezi geçerli olsa da otomatik girilmez", async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem("kt_oturum_acik", "1");
    render(<App />);
    await screen.findByRole("heading", { name: /Kim, ne zaman konuştu\?/i });

    server.use(http.get("/api/ornekler", () => HttpResponse.json([])));
    await user.click(screen.getByRole("button", { name: /Kilitle/i }));
    await waitFor(() => expect(screen.getByTestId("giris-dugmesi")).toBeInTheDocument());
    expect(window.sessionStorage.getItem("kt_kilitli")).toBe("1");
  });
});
