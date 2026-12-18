import * as L from 'leaflet';

/** Peta berkanvas dengan tampilan awal mencakup 8 wilayah Jawa Timur. */
export function buatPeta(el: HTMLElement, pusat: L.LatLngExpression, zum: number): L.Map {
  return L.map(el, { preferCanvas: true, zoomControl: true }).setView(pusat, zum);
}

/** Peta dasar OpenStreetMap (boleh dimatikan -> latar polos, §9.5). */
export function lapisDasar(): L.TileLayer {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; kontributor <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
}

/** bbox kotak pandang "minLon,minLat,maxLon,maxLat" untuk query && di basis data (T-3). */
export function bboxPeta(m: L.Map): string {
  const b = m.getBounds();
  const n = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)).toFixed(6);
  return [n(b.getWest(), -180, 180), n(b.getSouth(), -90, 90), n(b.getEast(), -180, 180), n(b.getNorth(), -90, 90)].join(',');
}

export const RAMP_BIRU = ['#deebf7', '#9ecae1', '#6baed6', '#3182bd', '#08519c'];
export const RAMP_HIJAU = ['#edf8e9', '#bae4b3', '#74c476', '#31a354', '#006d2c'];

/** Pewarnaan kelas 5 tingkat dari rasio 0..1 (presentasi saja). */
export function warnaKelas(rasio: number, ramp: string[]): string {
  const i = rasio < 0.1 ? 0 : rasio < 0.25 ? 1 : rasio < 0.5 ? 2 : rasio < 0.75 ? 3 : 4;
  return ramp[i];
}

/** Pewarnaan NJOP Rp200rb..Rp2jt (rentang data P16). */
export function warnaNjop(njop: number): string {
  return warnaKelas(Math.min(1, Math.max(0, (njop - 200000) / 1800000)), RAMP_HIJAU);
}

export const HITUNG_TOKEN = () => {
  const t: Record<string, number> = {};
  return (k: string) => (t[k] = (t[k] ?? 0) + 1);
};
