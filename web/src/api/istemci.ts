import type {
  AdGuncellemeIstegi,
  AnalizBaslatYaniti,
  ApiHataYaniti,
  DisariBicim,
  GirisYaniti,
  Ornek,
  SaglikYaniti,
  Sonuc,
  YenidenAnalizIstegi,
} from "./sozlesme";

export class ApiIstemciHatasi extends Error {
  readonly durum: number;
  readonly kod: string;

  constructor(durum: number, kod: string, mesaj: string) {
    super(mesaj);
    this.name = "ApiIstemciHatasi";
    this.durum = durum;
    this.kod = kod;
  }
}

/** Oturum (çerez) sunucuda geçersizse istemcinin kilit ekranına dönmesi için yayınlanan olay. */
export const OTURUM_BITTI_OLAYI = "kt:oturum-bitti";

export function apiTabanUrlAl(): string {
  const sahteEtkin = import.meta.env.VITE_SAHTE_API === "1";
  if (sahteEtkin) {
    return "";
  }
  const ozelUrl = import.meta.env.VITE_API_URL?.trim();
  if (!ozelUrl) {
    return "";
  }
  return ozelUrl.replace(/\/+$/, "");
}

export function apiYolu(yol: string): string {
  const taban = apiTabanUrlAl();
  const temizYol = yol.startsWith("/") ? yol : `/${yol}`;
  return `${taban}${temizYol}`;
}

async function jsonIstegi<T>(yol: string, ayarlar?: RequestInit): Promise<T> {
  let yanit: Response;
  try {
    yanit = await fetch(apiYolu(yol), {
      credentials: "include",
      ...ayarlar,
    });
  } catch {
    // Tarayıcının İngilizce "Failed to fetch" iletisi yerine anlaşılır Türkçe mesaj
    throw new ApiIstemciHatasi(
      0,
      "BAGLANTI_YOK",
      "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin."
    );
  }

  if (!yanit.ok) {
    let kod = "BILINMEYEN_HATA";
    let mesaj = `İstek başarısız oldu (${yanit.status}).`;
    try {
      const govde = (await yanit.json()) as Partial<ApiHataYaniti>;
      if (govde.hata) {
        kod = govde.hata.kod || kod;
        mesaj = govde.hata.mesaj || mesaj;
      }
    } catch {
      // JSON gövdesi yoksa durum kodu mesajını koru
    }
    if (yanit.status === 401 && kod === "YETKISIZ" && typeof window !== "undefined") {
      // Demo kilidi açıkken oturum çerezi süresi dolmuş ya da sunucu sıfırlanmış olabilir
      window.dispatchEvent(new CustomEvent(OTURUM_BITTI_OLAYI));
    }
    throw new ApiIstemciHatasi(yanit.status, kod, mesaj);
  }

  return (await yanit.json()) as T;
}

export async function girisYap(sifre: string): Promise<GirisYaniti> {
  return jsonIstegi<GirisYaniti>("/api/giris", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sifre }),
  });
}

export async function saglikGetir(): Promise<SaglikYaniti> {
  return jsonIstegi<SaglikYaniti>("/api/saglik", {
    method: "GET",
  });
}

export async function ornekleriGetir(): Promise<Ornek[]> {
  return jsonIstegi<Ornek[]>("/api/ornekler", { method: "GET" });
}

/**
 * Tarayıcının geçerli bir oturumu (demo kilidi kapalı ya da çerez geçerli) var mı?
 * Oturum çerezi HttpOnly olduğundan istemci onu okuyamaz; kilitli uçlardan biri denenir:
 * 401 → kilit ekranı, başarı → doğrudan içeri. Ağ hatasında kilit ekranı açılır
 * (giriş denemesi gerçek hatayı gösterir).
 */
export async function oturumGecerliMi(): Promise<boolean> {
  try {
    const yanit = await fetch(apiYolu("/api/ornekler"), { credentials: "include" });
    return yanit.ok;
  } catch {
    return false;
  }
}

/** SSE bağlantısı koptuğunda sebebi anlamak için: oturum bittiyse kilit ekranına dönülür. */
export function oturumuYenidenDene(): void {
  void ornekleriGetir().catch(() => undefined);
}

/** EventSource, API başka kaynaktaysa çerezi yalnızca `withCredentials` ile gönderir. */
export function olayKaynagiAc(url: string): EventSource {
  return new EventSource(url, { withCredentials: apiTabanUrlAl() !== "" });
}

/** `dosya`, `ornek_kimlik` ve `baglanti` alanlarından tam olarak biri verilmelidir. */
export interface AnalizGonderParametreleri {
  dosya?: File | null;
  /** GET /api/ornekler listesindeki kimlik; dosya yerine kullanılır */
  ornek_kimlik?: string | null;
  /** HTTPS ses dosyası veya Google Drive paylaşım bağlantısı */
  baglanti?: string | null;
  konusmaci_sayisi?: number | null;
  esik?: number | null;
  referans?: File | null;
}

export async function analizBaslat(
  parametreler: AnalizGonderParametreleri
): Promise<AnalizBaslatYaniti> {
  const dosyaVar = Boolean(parametreler.dosya);
  const ornekVar = Boolean(parametreler.ornek_kimlik);
  const baglantiVar = Boolean(parametreler.baglanti?.trim());
  const secimSayisi = [dosyaVar, ornekVar, baglantiVar].filter(Boolean).length;
  if (secimSayisi !== 1) {
    throw new ApiIstemciHatasi(
      400,
      secimSayisi === 0 ? "DOSYA_EKSIK" : "DOSYA_VE_ORNEK",
      secimSayisi === 0
        ? "Analiz başlatmak için bir ses dosyası, örnek kayıt veya bağlantı seçin."
        : "Dosya, örnek kayıt ve bağlantıdan yalnızca biri seçilmelidir."
    );
  }

  const form = new FormData();
  if (parametreler.dosya) {
    form.append("dosya", parametreler.dosya);
  } else if (parametreler.ornek_kimlik) {
    form.append("ornek_kimlik", parametreler.ornek_kimlik);
  } else if (parametreler.baglanti) {
    form.append("baglanti", parametreler.baglanti.trim());
  }
  if (
    typeof parametreler.konusmaci_sayisi === "number" &&
    Number.isFinite(parametreler.konusmaci_sayisi) &&
    parametreler.konusmaci_sayisi > 0
  ) {
    form.append("konusmaci_sayisi", String(parametreler.konusmaci_sayisi));
  }
  if (
    typeof parametreler.esik === "number" &&
    Number.isFinite(parametreler.esik) &&
    parametreler.esik > 0
  ) {
    form.append("esik", String(parametreler.esik));
  }
  if (parametreler.referans) {
    form.append("referans", parametreler.referans);
  }

  return jsonIstegi<AnalizBaslatYaniti>("/api/analizler", {
    method: "POST",
    body: form,
  });
}

export async function analizSonucuGetir(id: string): Promise<Sonuc> {
  return jsonIstegi<Sonuc>(`/api/analizler/${encodeURIComponent(id)}`, {
    method: "GET",
  });
}

export async function analizYenidenCalistir(
  id: string,
  istek: YenidenAnalizIstegi
): Promise<Sonuc> {
  return jsonIstegi<Sonuc>(
    `/api/analizler/${encodeURIComponent(id)}/yeniden`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(istek),
    }
  );
}

export async function konusmaciAdlariGuncelle(
  id: string,
  adlar: AdGuncellemeIstegi
): Promise<Sonuc> {
  return jsonIstegi<Sonuc>(`/api/analizler/${encodeURIComponent(id)}/adlar`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(adlar),
  });
}

export function analizSesUrl(id: string): string {
  return apiYolu(`/api/analizler/${encodeURIComponent(id)}/ses`);
}

export function analizDisariUrl(id: string, bicim: DisariBicim): string {
  return apiYolu(
    `/api/analizler/${encodeURIComponent(id)}/disari?bicim=${encodeURIComponent(bicim)}`
  );
}

export function analizOlaylarUrl(id: string): string {
  return apiYolu(`/api/analizler/${encodeURIComponent(id)}/olaylar`);
}
