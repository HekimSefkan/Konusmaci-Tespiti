import { describe, expect, it } from "vitest";
import {
  ORNEK_ABJXC,
  ORNEK_KIMLIK_DESENI,
  ORNEK_LISTESI,
  ornekTanimiBul,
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

  it("örnek listesi API sözleşmesine uyar ve her kimlik bir sonuca çözülür", () => {
    expect(ORNEK_LISTESI).toHaveLength(4);
    for (const ornek of ORNEK_LISTESI) {
      expect(ornek.kimlik).toMatch(ORNEK_KIMLIK_DESENI);
      expect(ornek.sure_sn).toBeGreaterThan(0);
      expect(ornekTanimiBul(ornek.kimlik)?.sonuc.sure_sn).toBe(ornek.sure_sn);
    }
    expect(ORNEK_LISTESI.filter((o) => !o.referansli)).toHaveLength(1);
    expect(ornekTanimiBul("../etc/passwd")).toBeNull();
  });

  it("özet cümlesi gerçek sunucunun biçimindedir", () => {
    expect(ORNEK_ABJXC.ozet.cumle).toMatch(/^Kayıtta tek kişi konuşuyor/);
    expect(ORNEK_SLDWJ.ozet.cumle).toMatch(/^Kayıtta 3 kişi konuşuyor\./);
    expect(ORNEK_PANEL_30DK.ozet.cumle).toContain("400 kez değişiyor");
  });
});
