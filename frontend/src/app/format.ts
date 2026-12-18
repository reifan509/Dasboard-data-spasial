// Hanya pemformatan tampilan. Semua angka dihitung di PostgreSQL.
export const angka = (n: unknown, d = 0): string =>
  n === null || n === undefined || n === '' ? '–'
    : new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(n));

export const rupiah = (n: unknown, d = 0): string => (n === null || n === undefined ? '–' : 'Rp' + angka(n, d));

/** Rp2,51 T / Rp1.004,7 M */
export function rupiahRingkas(n: unknown): string {
  const v = Number(n);
  if (!isFinite(v)) return '–';
  if (Math.abs(v) >= 1e12) return 'Rp' + angka(v / 1e12, 2) + ' T';
  if (Math.abs(v) >= 1e9) return 'Rp' + angka(v / 1e9, 1) + ' M';
  if (Math.abs(v) >= 1e6) return 'Rp' + angka(v / 1e6, 1) + ' jt';
  return rupiah(v);
}

export const miliar = (n: unknown): string => angka(Number(n) / 1e9, 1);
export const meter = (n: unknown): string => angka(n, 1) + ' m';
export const waktu = (iso: string): string =>
  new Date(iso).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'medium' });
