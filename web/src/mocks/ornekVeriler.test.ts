import { describe, expect, it } from "vitest";
import {
  ORNEK_ABJXC,
  ORNEK_LUVFZ,
  ORNEK_PANEL_30DK,
  ORNEK_SLDWJ,
} from "./ornekVeriler";

describe("Sahte analiz sonuçları (data/sample RTTM ve 30 dk panel)", () => {
  it("sldwj örneği 3 konuşmacı ve 90 sn süreli olmalı", () => {
    expect(ORNEK_SLDWJ.sure_sn).toBe(90);
    expect(ORNEK_SLDWJ.ozet.konusmaci_sayisi).toBe(3);
    expect(ORNEK_SLDWJ.konusmacilar).toHaveLength(3);
    expect(ORNEK_SLDWJ.dalga.noktalar).toHaveLength(2000);
    expect(ORNEK_SLDWJ.teknik.vad_bolgeleri.length).toBeGreaterThan(0);
    expect(ORNEK_SLDWJ.teknik.benzerlik.matris).toHaveLength(3);
  });

  it("luvfz örneği 7 konuşmacı içermeli", () => {
    expect(ORNEK_LUVFZ.sure_sn).toBe(90);
    expect(ORNEK_LUVFZ.ozet.konusmaci_sayisi).toBe(7);
    expect(ORNEK_LUVFZ.konusmacilar).toHaveLength(7);
  });

  it("abjxc örneği tek konuşmacılı olmalı", () => {
    expect(ORNEK_ABJXC.ozet.konusmaci_sayisi).toBe(1);
    expect(ORNEK_ABJXC.ozet.degisim_sayisi).toBe(0);
    expect(ORNEK_ABJXC.konusmacilar).toHaveLength(1);
  });

  it("30 dakikalık büyük panel örneği 8 konuşmacı ve 400 değişim içermeli", () => {
    expect(ORNEK_PANEL_30DK.sure_sn).toBe(1800);
    expect(ORNEK_PANEL_30DK.ozet.konusmaci_sayisi).toBe(8);
    expect(ORNEK_PANEL_30DK.ozet.degisim_sayisi).toBe(400);
    expect(ORNEK_PANEL_30DK.degisimler).toHaveLength(400);
    expect(ORNEK_PANEL_30DK.dalga.noktalar).toHaveLength(2000);
  });
});
