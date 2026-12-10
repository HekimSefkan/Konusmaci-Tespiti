/**
 * Sonuç ekranının ses motoru.
 *
 * Tek bir <audio> öğesini sarar ve (kullanıcı oynatma başlattığında) Web Audio
 * AnalyserNode'una bağlar. Ses şiddeti ve frekans verisi yalnızca oynatma
 * sürerken, tek bir requestAnimationFrame döngüsünde okunur; küreler, dairesel
 * görselleştirici ve konuşma akışı bu kareye abone olur. Böylece React her karede
 * yeniden çizilmez.
 *
 * Tasarım kuralı: ses asla kendiliğinden çalmaz; `cal()` yalnızca kullanıcı
 * etkileşimiyle çağrılır.
 */

export interface KareBilgisi {
  /** audio.currentTime (sn) */
  zaman: number;
  /** 0–1 arası yumuşatılmış ses şiddeti (RMS) */
  seviye: number;
  /** analizör frekans verisi (0–255), analizör yoksa boş */
  spektrum: Uint8Array;
  caliyor: boolean;
}

export type KareDinleyici = (kare: KareBilgisi) => void;
export type DurumDinleyici = () => void;

const ANALIZ_FFT = 256;

type AudioCtxYapici = typeof AudioContext;

function audioContextYapicisi(): AudioCtxYapici | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioCtxYapici })
      .webkitAudioContext
  );
}

export class SesMotoru {
  readonly ses: HTMLAudioElement;

  private baglam: AudioContext | null = null;
  private analizor: AnalyserNode | null = null;
  private kaynak: MediaElementAudioSourceNode | null = null;
  private grafikDenendi = false;

  private frekansVeri: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private zamanVeri: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  private seviye = 0;

  private durmaZamani: number | null = null;
  private rafId = 0;
  private yoketildi = false;

  private readonly kareDinleyicileri = new Set<KareDinleyici>();
  private readonly durumDinleyicileri = new Set<DurumDinleyici>();
  private readonly ortamDinleyicileri: Array<() => void> = [];

  constructor(url: string, caprazKaynak = false) {
    this.ses = new Audio();
    this.ses.preload = "metadata";
    if (caprazKaynak) this.ses.crossOrigin = "use-credentials";
    if (url) this.ses.src = url;

    const durumOlayi = () => {
      this.durumuBildir();
      this.dongunuAyarla();
    };
    for (const ad of ["play", "pause", "ended", "ratechange", "loadedmetadata", "seeked"]) {
      this.ses.addEventListener(ad, durumOlayi);
      this.ortamDinleyicileri.push(() =>
        this.ses.removeEventListener(ad, durumOlayi)
      );
    }
  }

  // ---- Durum ----------------------------------------------------------

  get caliyor(): boolean {
    return !this.ses.paused && !this.ses.ended;
  }

  get zaman(): number {
    return this.ses.currentTime || 0;
  }

  get sure(): number {
    return Number.isFinite(this.ses.duration) ? this.ses.duration : 0;
  }

  get hiz(): number {
    return this.ses.playbackRate;
  }

  get analizorVar(): boolean {
    return this.analizor !== null;
  }

  // ---- Abonelikler ----------------------------------------------------

  /** Her animasyon karesinde (yalnızca oynatma sürerken ve sönümlenirken) çağrılır. */
  kareyeAboneOl(dinleyici: KareDinleyici): () => void {
    this.kareDinleyicileri.add(dinleyici);
    return () => this.kareDinleyicileri.delete(dinleyici);
  }

  /** Oynat/duraklat/hız/süre gibi seyrek durum değişimlerinde çağrılır. */
  durumaAboneOl(dinleyici: DurumDinleyici): () => void {
    this.durumDinleyicileri.add(dinleyici);
    return () => this.durumDinleyicileri.delete(dinleyici);
  }

  // ---- Kontroller (yalnızca kullanıcı etkileşiminden) -----------------

  async cal(): Promise<void> {
    if (this.yoketildi) return;
    this.grafigiKur();
    try {
      await this.baglam?.resume();
    } catch {
      // Bağlam devam ettirilemese de ses çalmaya devam eder
    }
    try {
      await this.ses.play();
    } catch {
      // Kullanıcı etkileşimi yoksa ya da kaynak hazır değilse sessizce vazgeç
    }
  }

  duraklat(): void {
    this.durmaZamani = null;
    this.ses.pause();
  }

  async oynatDuraklat(): Promise<void> {
    if (this.caliyor) {
      this.duraklat();
    } else {
      this.durmaZamani = null;
      await this.cal();
    }
  }

  git(saniye: number): void {
    const sinir = this.sure > 0 ? this.sure : Infinity;
    this.ses.currentTime = Math.max(0, Math.min(sinir, saniye));
    this.kareyiHemenBildir();
  }

  /** `bas`'tan başlatır; `bit`'te kendiliğinden duraklar (yalnızca o parçayı dinletmek için). */
  async parcayiCal(bas: number, bit: number): Promise<void> {
    this.git(bas);
    this.durmaZamani = bit;
    await this.cal();
  }

  /** `bas`'tan başlatır ve kayıt boyunca sürer (konuşma akışı balonları). */
  async buradanCal(bas: number): Promise<void> {
    this.durmaZamani = null;
    this.git(bas);
    await this.cal();
  }

  hizAyarla(oran: number): void {
    this.ses.playbackRate = oran;
    this.ses.defaultPlaybackRate = oran;
  }

  get parcaModu(): boolean {
    return this.durmaZamani !== null;
  }

  yoket(): void {
    this.yoketildi = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.ortamDinleyicileri.forEach((f) => f());
    this.kareDinleyicileri.clear();
    this.durumDinleyicileri.clear();
    try {
      this.ses.pause();
      this.ses.removeAttribute("src");
      this.ses.load();
    } catch {
      // jsdom gibi ortamlarda load() desteklenmeyebilir
    }
    try {
      this.kaynak?.disconnect();
      this.analizor?.disconnect();
    } catch {
      // zaten bağlı değil
    }
    void this.baglam?.close().catch(() => {});
    this.baglam = null;
    this.analizor = null;
    this.kaynak = null;
  }

  // ---- İç işleyiş -----------------------------------------------------

  private grafigiKur(): void {
    if (this.grafikDenendi) return;
    this.grafikDenendi = true;
    const Yapici = audioContextYapicisi();
    if (!Yapici) return;
    try {
      this.baglam = new Yapici();
      this.kaynak = this.baglam.createMediaElementSource(this.ses);
      this.analizor = this.baglam.createAnalyser();
      this.analizor.fftSize = ANALIZ_FFT;
      this.analizor.smoothingTimeConstant = 0.78;
      this.kaynak.connect(this.analizor);
      this.analizor.connect(this.baglam.destination);
      this.frekansVeri = new Uint8Array(this.analizor.frequencyBinCount);
      this.zamanVeri = new Uint8Array(this.analizor.fftSize);
    } catch {
      // Analizör kurulamazsa yalnızca çalma işlevi sürer
      this.analizor = null;
      this.kaynak = null;
    }
  }

  private durumuBildir(): void {
    this.durumDinleyicileri.forEach((f) => f());
  }

  private dongunuAyarla(): void {
    if (this.yoketildi || this.rafId) return;
    if (this.caliyor || this.seviye > 0.004) {
      this.rafId = requestAnimationFrame(this.kare);
    } else {
      this.kareyiHemenBildir();
    }
  }

  private kareyiHemenBildir(): void {
    this.kareDinleyicileri.forEach((f) => f(this.kareBilgisi()));
  }

  private kareBilgisi(): KareBilgisi {
    return {
      zaman: this.zaman,
      seviye: this.seviye,
      spektrum: this.frekansVeri,
      caliyor: this.caliyor,
    };
  }

  private readonly kare = (): void => {
    this.rafId = 0;
    if (this.yoketildi) return;

    const caliyor = this.caliyor;

    if (this.durmaZamani !== null && this.zaman >= this.durmaZamani) {
      this.durmaZamani = null;
      this.ses.pause();
    }

    let hedef = 0;
    if (caliyor && this.analizor) {
      this.analizor.getByteFrequencyData(this.frekansVeri);
      this.analizor.getByteTimeDomainData(this.zamanVeri);
      let toplam = 0;
      for (let i = 0; i < this.zamanVeri.length; i += 1) {
        const v = (this.zamanVeri[i] - 128) / 128;
        toplam += v * v;
      }
      const rms = Math.sqrt(toplam / this.zamanVeri.length);
      // Konuşma sesinde RMS ≈ 0,05–0,3: görsel olarak 0–1 aralığına aç
      hedef = Math.min(1, rms * 3.4);
    } else if (caliyor) {
      // Analizör yoksa (ör. eski tarayıcı) hafif sabit bir canlılık göster
      hedef = 0.45;
    }

    // Yükselirken hızlı, düşerken yavaş: akıcı bir "vuruş" hissi
    const katsayi = hedef > this.seviye ? 0.38 : 0.12;
    this.seviye += (hedef - this.seviye) * katsayi;
    if (!caliyor && this.seviye < 0.004) {
      this.seviye = 0;
      this.frekansVeri.fill(0);
    }

    this.kareyiHemenBildir();

    if (!this.rafId && (this.caliyor || this.seviye > 0)) {
      this.rafId = requestAnimationFrame(this.kare);
    }
  };
}
