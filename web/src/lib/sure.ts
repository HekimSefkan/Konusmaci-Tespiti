/**
 * Saniye cinsinden süreyi okunaklı `dk:sn` veya `sa:dk:sn` biçimine çevirir.
 */
export function sureBicimle(saniye: number): string {
  if (!Number.isFinite(saniye) || saniye < 0) return "0:00";
  const toplam = Math.round(saniye);
  const saat = Math.floor(toplam / 3600);
  const dakika = Math.floor((toplam % 3600) / 60);
  const sn = toplam % 60;
  const snYazi = String(sn).padStart(2, "0");
  if (saat > 0) {
    return `${saat}:${String(dakika).padStart(2, "0")}:${snYazi}`;
  }
  return `${dakika}:${snYazi}`;
}

export function kesinSureBicimle(saniye: number): string {
  if (!Number.isFinite(saniye) || saniye < 0) return "0,0 sn";
  if (saniye < 60) {
    return `${saniye.toFixed(1).replace(".", ",")} sn`;
  }
  return sureBicimle(saniye);
}

export function boyutBicimle(bayt: number): string {
  if (!Number.isFinite(bayt) || bayt <= 0) return "0 B";
  if (bayt < 1024) return `${bayt} B`;
  if (bayt < 1024 * 1024) return `${(bayt / 1024).toFixed(1).replace(".", ",")} KB`;
  return `${(bayt / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
