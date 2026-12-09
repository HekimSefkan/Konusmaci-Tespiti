import type {
  AdGuncellemeIstegi,
  AnalizBaslatYaniti,
  ApiHataYaniti,
  DisariBicim,
  GirisYaniti,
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
  const yanit = await fetch(apiYolu(yol), {
    credentials: "include",
    ...ayarlar,
  });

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

export interface AnalizGonderParametreleri {
  dosya: File;
  konusmaci_sayisi?: number | null;
  esik?: number | null;
  referans?: File | null;
  /** İstemcide çizilen örnek kayıt kimliği gibi isteğe bağlı ipucu */
  ornek_kimlik?: string;
}

export async function analizBaslat(
  parametreler: AnalizGonderParametreleri
): Promise<AnalizBaslatYaniti> {
  const form = new FormData();
  form.append("dosya", parametreler.dosya);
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
  if (parametreler.ornek_kimlik) {
    form.append("ornek_kimlik", parametreler.ornek_kimlik);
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
