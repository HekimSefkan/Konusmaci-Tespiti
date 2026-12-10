/**
 * Konuşmacı Tespiti REST + SSE API Sözleşmesi
 * Python arka ucu ve MSW sahte API bu tiplerle birebir uyumludur.
 */

export interface ApiHataDetay {
  kod: string;
  mesaj: string;
}

export interface ApiHataYaniti {
  hata: ApiHataDetay;
}

export interface GirisIstegi {
  sifre: string;
}

export interface GirisYaniti {
  tamam: boolean;
}

export interface SaglikYaniti {
  hazir: boolean;
  cihaz: string;
  gpu_adi: string | null;
  sira: number;
}

/** GET /api/ornekler: sunucudaki örnek kayıtlar (KT_ORNEK_DIZIN) */
export interface Ornek {
  kimlik: string;
  ad: string;
  sure_sn: number;
  referansli: boolean;
}

export interface AnalizBaslatYaniti {
  id: string;
  sira: number;
}

export type IslemAsamaAdi =
  | "okuma"
  | "vad"
  | "oznitelik"
  | "kumeleme"
  | "hazirlik";

export interface SseSiraOlayi {
  konum: number;
}

/**
 * Aşama sırası: [hazirlik: yalnızca modeller hazır değilken, işin en başında]
 * → okuma → vad → oznitelik → kumeleme.
 * kumeleme 0–0,9 arası kümelemeyi, 0,9–1,0 arası "Sonuç hazırlanıyor" adımını taşır.
 */
export interface SseAsamaOlayi {
  ad: IslemAsamaAdi;
  oran: number;
  metin: string;
  /** İsteğe bağlı: VAD tamamlandığında konuşma bölgelerini dalga üzerinde erken göstermek için */
  vad_bolgeleri?: Array<[number, number]>;
}

export interface SseTamamOlayi {
  id: string;
}

export interface SseHataOlayi {
  mesaj: string;
}

export interface OzetBilgisi {
  cumle: string;
  konusmaci_sayisi: number;
  degisim_sayisi: number;
}

export interface KonusmaciBilgisi {
  kod: string;
  ad: string;
  renk: string;
  toplam_sn: number;
  pay: number;
  en_uzun: [number, number];
}

export interface Segment {
  bas: number;
  bit: number;
  kod: string;
}

export interface KonusmaciDegisimi {
  zaman: number;
  onceki: string;
  sonraki: string;
}

export interface DalgaVerisi {
  noktalar: Array<[number, number]>;
  adim_sn: number;
}

export interface AsamaSureleri {
  okuma: number;
  vad: number;
  oznitelik: number;
  kumeleme: number;
}

export interface BenzerlikMatrisi {
  kodlar: string[];
  matris: number[][];
}

export interface GommeNoktasi {
  x: number;
  y: number;
  kod: string;
  bas: number;
  bit: number;
}

export interface DegerlendirmeMetrikleri {
  der: number;
  jer: number;
  f1: number;
  kacirilan: number;
  yanlis_alarm: number;
  karisiklik: number;
}

export interface TeknikDetaylar {
  yontem: string;
  esik: number;
  cihaz: string;
  asama_sureleri: AsamaSureleri;
  vad_bolgeleri: Array<[number, number]>;
  benzerlik: BenzerlikMatrisi;
  gomme_haritasi: GommeNoktasi[];
  metrikler: DegerlendirmeMetrikleri | null;
  referans: Segment[] | null;
  rttm: string;
}

export interface Sonuc {
  id: string;
  dosya_adi: string;
  sure_sn: number;
  islem_sn: number;
  ozet: OzetBilgisi;
  konusmacilar: KonusmaciBilgisi[];
  segmentler: Segment[];
  degisimler: KonusmaciDegisimi[];
  dalga: DalgaVerisi;
  teknik: TeknikDetaylar;
}

export interface YenidenAnalizIstegi {
  konusmaci_sayisi?: number | null;
  esik?: number | null;
}

export type AdGuncellemeIstegi = Record<string, string>;

export type DisariBicim = "rttm" | "csv" | "json";
