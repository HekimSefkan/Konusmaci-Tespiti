import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TemaSaglayici } from "@/context/TemaContext";
import { ORNEK_SLDWJ } from "@/mocks/ornekVeriler";
import { TeknikGorunum } from "./TeknikGorunum";

function teknikGorunumuOlustur(hatalar: [number, number, number]) {
  const sonuc = structuredClone(ORNEK_SLDWJ);
  sonuc.teknik.metrikler = {
    der: 0,
    jer: 0,
    f1: 1,
    kacirilan: hatalar[0],
    yanlis_alarm: hatalar[1],
    karisiklik: hatalar[2],
  };
  sonuc.teknik.referans = [{ bas: 0, bit: 100, kod: "spk00" }];

  render(
    <TemaSaglayici>
      <TeknikGorunum sonuc={sonuc} onPencereDinle={vi.fn()} />
    </TemaSaglayici>
  );
}

describe("DER bileşen çubuğu", () => {
  it("düşük DER'de yalnızca hatalı süre kadar yer kaplar", () => {
    teknikGorunumuOlustur([0.1, 0.05, 0.05]);

    const bilesenler = screen.getAllByTestId("der-hata-bileseni");
    const dogruSure = screen.getByTestId("der-dogru-sure");
    const toplamHataGenisligi = bilesenler.reduce(
      (toplam, bilesen) => toplam + Number.parseFloat((bilesen as HTMLElement).style.width),
      0
    );

    expect(toplamHataGenisligi).toBeCloseTo(0.2);
    expect(dogruSure).toHaveStyle({ width: "99.8%" });
    expect(screen.getByText("Hatalı süre: toplam konuşmanın %0.2'i")).toBeInTheDocument();
  });

  it("yüksek DER'de doğru süre kadar boş alan bırakır", () => {
    teknikGorunumuOlustur([40, 20, 15]);

    const bilesenler = screen.getAllByTestId("der-hata-bileseni");
    const dogruSure = screen.getByTestId("der-dogru-sure");
    const toplamHataGenisligi = bilesenler.reduce(
      (toplam, bilesen) => toplam + Number.parseFloat((bilesen as HTMLElement).style.width),
      0
    );

    expect(toplamHataGenisligi).toBeCloseTo(75);
    expect(dogruSure).toHaveStyle({ width: "25%" });
    expect(screen.getByText("Hatalı süre: toplam konuşmanın %75.0'i")).toBeInTheDocument();
  });
});
