import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from './api.config';

// Respons berasal dari PostgreSQL (JSON/GeoJSON); bentuknya dibiarkan longgar.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Obj = any;

/** Status satu panel: sedang memuat / berhasil / galat. */
export interface Muat<T> { s: 'muat' | 'ok' | 'galat'; d?: T; e?: string; }
export const memuat = <T>(): Muat<T> => ({ s: 'muat' });

export function pesanGalat(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'Backend tidak dapat dihubungi (periksa apakah Spring Boot berjalan).';
    return e.error?.pesan ?? `Galat ${e.status}`;
  }
  return 'Terjadi kesalahan tak terduga';
}

/** Klien tipis: tidak ada perhitungan bisnis, hanya memanggil endpoint Lampiran A. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  private get<T = Obj>(path: string, params: Record<string, string | number | null | undefined> = {}) {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
    }
    return firstValueFrom(this.http.get<T>(`${API_BASE}${path}`, { params: p }));
  }

  kpi(dari: string, sampai: string, radiusM: number) { return this.get('/kpi', { dari, sampai, radius: radiusM }); }
  wilayahGeojson(bbox: string) { return this.get('/wilayah/geojson', { bbox }); }
  peringkat(dari: string, sampai: string) { return this.get('/wilayah/peringkat', { dari, sampai }); }
  gudangGeojson() { return this.get('/gudang/geojson'); }
  zona(radiusM: number) { return this.get('/gudang/zona', { radius: radiusM }); }
  titikGeojson(bbox: string, zum: number) { return this.get('/titik/geojson', { bbox, zum }); }
  terdekat(lon: number, lat: number, n = 5) { return this.get('/titik/terdekat', { lon, lat, n }); }
  parselGeojson(bbox: string) { return this.get('/parsel/geojson', { bbox }); }
  infoParsel(id: number) { return this.get(`/parsel/${id}`); }
  ubahNjop(id: number, njop: number, pengguna: string) {
    return firstValueFrom(this.http.patch<Obj>(`${API_BASE}/parsel/${id}/njop`,
      { njop_per_m2: njop }, { headers: pengguna ? { 'X-Pengguna': pengguna } : {} }));
  }
  tren(tahun: string) { return this.get('/tren/bulanan', { tahun }); }
  mutu() { return this.get('/mutu'); }
  segarkanMutu() { return firstValueFrom(this.http.post<Obj>(`${API_BASE}/mutu/segarkan`, {})); }
  audit(limit = 10) { return this.get('/audit', { limit }); }
  kinerja() { return this.get('/kinerja'); }
}
