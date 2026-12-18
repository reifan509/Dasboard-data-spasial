import { AfterViewInit, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { ApiService, Muat, Obj, memuat, pesanGalat } from './api.service';
import { angka, meter, rupiah, rupiahRingkas, waktu } from './format';
import { RAMP_HIJAU, bboxPeta, buatPeta, lapisDasar, warnaNjop } from './peta';

@Component({
  selector: 'app-parsel',
  imports: [FormsModule],
  template: `
  <header class="judul"><div><h1>Pemetaan Parsel</h1>
    <span class="sub">Bidang tanah di wilayah Lumajang · warna menurut NJOP per m²</span></div></header>

  <section class="grid-utama">
    <!-- F-8 -->
    <div class="panel peta-panel">
      <div class="panel-kepala">Peta Bidang Tanah <span class="tag">parsel · && + GiST · ST_Area(::geography)</span></div>
      <div class="peta-bungkus"><div #peta class="peta"></div>
        @if (pesanPeta()) { <div class="lapisan info">{{ pesanPeta() }}</div> }
        <div class="legenda"><b>NJOP / m²</b>
          <div class="skala">@for (w of ramp; track w) { <i [style.background]="w"></i> }</div>
          <span>Rp200 rb → Rp2 jt</span></div>
      </div>
    </div>

    <div class="kolom-kanan">
      <!-- F-9 -->
      <div class="panel">
        <div class="panel-kepala">Detail Bidang Terpilih <span class="tag">f_info_parsel()</span></div>
        @if (!detail()) { <div class="state">Klik sebuah bidang pada peta.</div> }
        @else {
          @switch (detail()!.s) {
            @case ('muat') { <div class="state">Memuat…</div> }
            @case ('galat') { <div class="state galat">{{ detail()!.e }}</div> }
            @default {
              <dl class="detail">
                <dt>NOP</dt><dd><b>{{ detail()!.d.nop }}</b></dd>
                <dt>Pemilik</dt><dd>{{ detail()!.d.pemilik ?? '–' }}</dd>
                <dt>Luas</dt><dd>{{ angka(detail()!.d.luas_m2, 1) }} m²</dd>
                <dt>NJOP/m²</dt><dd>{{ rupiah(detail()!.d.njop_per_m2, 2) }}</dd>
                <dt>Total NJOP</dt><dd>{{ rupiahRingkas(detail()!.d.total_njop) }}</dd>
                <dt>Centroid</dt><dd>{{ detail()!.d.centroid_lon }}, {{ detail()!.d.centroid_lat }}</dd>
                <dt>Gudang terdekat</dt><dd>{{ detail()!.d.gudang_terdekat }} · {{ meter(detail()!.d.jarak_gudang_m) }}</dd>
              </dl>
              <form class="ubah" (submit)="$event.preventDefault(); simpanNjop()">
                <b>Ubah NJOP per m²</b>
                <div class="baris"><input type="number" name="njop" min="1" step="1000" [(ngModel)]="njopBaru" placeholder="mis. 1500000">
                  <input type="text" name="peng" [(ngModel)]="pengguna" placeholder="nama penilai"></div>
                <button class="btn" type="submit" [disabled]="menyimpan()">{{ menyimpan() ? 'Menyimpan…' : 'Simpan' }}</button>
                @if (pesanSimpan()) { <div class="state" [class.galat]="galatSimpan()">{{ pesanSimpan() }}</div> }
              </form>
            }
          }
        }
      </div>

      <!-- F-10 -->
      <div class="panel">
        <div class="panel-kepala">Pemeriksaan Mutu Data Spasial <span class="tag">mv_mutu_data_spasial</span>
          <button class="btn kecil" (click)="segarkanMutu()">Segarkan</button></div>
        @switch (mutu().s) {
          @case ('muat') { <div class="state">Memuat…</div> }
          @case ('galat') { <div class="state galat">{{ mutu().e }}</div> }
          @default {
            <ul class="mutu">
              @for (m of mutu().d; track m.kode) {
                <li><span class="titik" [class.merah]="m.jumlah > 0 && m.tingkat === 'kritis'" [class.kuning]="m.jumlah > 0 && m.tingkat !== 'kritis'"></span>
                  <span class="ket">{{ m.indikator }}
                    @if (m.rincian) { <small>{{ m.rincian }}</small> }</span>
                  <b>{{ angka(m.jumlah) }}</b></li>
              } @empty { <li class="state">Belum ada indikator.</li> }
            </ul>
          }
        }
      </div>
    </div>
  </section>

  <section class="grid-bawah">
    <!-- F-11 -->
    <div class="panel">
      <div class="panel-kepala">Jejak Audit Perubahan Data <span class="tag">audit_log · trigger tf_audit</span></div>
      @switch (audit().s) {
        @case ('muat') { <div class="state">Memuat…</div> }
        @case ('galat') { <div class="state galat">{{ audit().e }}</div> }
        @default {
          <ul class="audit">
            @for (a of audit().d; track a.id_audit) {
              <li><time>{{ waktu(a.waktu) }}</time>
                <span class="aksi" [class.hapus]="a.aksi === 'DELETE'" [class.baru]="a.aksi === 'INSERT'">{{ a.aksi }}</span>
                <span>{{ a.tabel }} #{{ a.kunci }} —
                  @for (u of ubahan(a); track u.kolom) { <code>{{ u.kolom }}</code> {{ u.lama }} → {{ u.baru }} }
                  oleh <b>{{ a.oleh }}</b></span></li>
            } @empty { <li class="state">Belum ada perubahan tercatat. Ubah NJOP sebuah parsel untuk mengujinya.</li> }
          </ul>
        }
      }
    </div>

    <!-- F-12 -->
    <div class="panel">
      <div class="panel-kepala">Kinerja Kueri — sebelum vs sesudah <span class="tag">EXPLAIN (ANALYZE, BUFFERS)</span></div>
      @switch (kinerja().s) {
        @case ('muat') { <div class="state">Memuat…</div> }
        @case ('galat') { <div class="state galat">{{ kinerja().e }}</div> }
        @default {
          @if (kinerja().d?.length) {
            <table><thead><tr><th>Kueri</th><th class="r">Sebelum</th><th class="r">Sesudah</th><th class="r">Buffer</th></tr></thead><tbody>
              @for (k of kinerja().d; track k.id_ukur) {
                <tr><td>{{ k.kueri }}</td><td class="r">{{ angka(k.sebelum_ms, 2) }} ms</td><td class="r">{{ angka(k.sesudah_ms, 2) }} ms</td>
                  <td class="r">{{ angka(k.buffer_sebelum) }} → {{ angka(k.buffer_sesudah) }}</td></tr> }
            </tbody></table>
          } @else {
            <div class="state">Belum ada hasil pengukuran. Jalankan <code>db/06_ukur_kinerja.sql</code>, lalu catat angka milik kelompok sendiri ke tabel <code>hasil_kinerja</code>.</div>
          }
        }
      }
    </div>
  </section>`,
})
export class Parsel implements AfterViewInit, OnDestroy {
  private api = inject(ApiService);
  private petaEl = viewChild.required<ElementRef<HTMLDivElement>>('peta');

  readonly angka = angka; readonly meter = meter; readonly rupiah = rupiah;
  readonly rupiahRingkas = rupiahRingkas; readonly waktu = waktu; readonly ramp = RAMP_HIJAU;

  detail = signal<Muat<Obj> | null>(null);
  mutu = signal<Muat<Obj[]>>(memuat());
  audit = signal<Muat<Obj[]>>(memuat());
  kinerja = signal<Muat<Obj[]>>(memuat());
  pesanPeta = signal('');
  menyimpan = signal(false);
  pesanSimpan = signal('');
  galatSimpan = signal(false);
  njopBaru: number | null = null;
  pengguna = '';

  private peta!: L.Map;
  private lapisan = L.layerGroup();
  private sorot = L.layerGroup();
  private token = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private idTerpilih: number | null = null;

  ngAfterViewInit() {
    this.peta = buatPeta(this.petaEl().nativeElement, [-8.165, 113.19], 14);
    lapisDasar().addTo(this.peta);
    this.lapisan.addTo(this.peta); this.sorot.addTo(this.peta);
    this.peta.on('moveend', () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.muatParsel(), 250); });
    this.muatParsel(); this.muatMutu(); this.muatAudit(); this.muatKinerja();
  }

  ngOnDestroy() { this.peta?.remove(); }

  private async muatParsel() {
    const t = ++this.token;
    try {
      const d = await this.api.parselGeojson(bboxPeta(this.peta));
      if (t !== this.token) return;
      this.lapisan.clearLayers();
      this.pesanPeta.set(d.features.length ? '' : 'Tidak ada parsel pada tampilan ini.');
      L.geoJSON(d, {
        style: f => ({ color: '#14532d', weight: 0.5, fillOpacity: 0.75, fillColor: warnaNjop(Number(f?.properties.njop_per_m2)) }),
        onEachFeature: (f, l) => {
          l.bindTooltip(`NOP ${f.properties.nop}<br>${rupiah(f.properties.njop_per_m2)}/m²`, { sticky: true });
          l.on('click', (e: L.LeafletMouseEvent) => { L.DomEvent.stopPropagation(e); this.pilih(f.properties.id_parsel, l as L.Path); });
        },
      }).addTo(this.lapisan);
    } catch (e) { this.pesanPeta.set(pesanGalat(e)); }
  }

  async pilih(id: number, layer?: L.Path) {
    this.idTerpilih = id;
    this.pesanSimpan.set('');
    this.detail.set(memuat());
    if (layer) { this.sorot.clearLayers(); if ('getBounds' in layer) L.rectangle((layer as L.Polygon).getBounds(), { color: '#e8590c', weight: 3, fill: false, interactive: false }).addTo(this.sorot); }
    try {
      const d = await this.api.infoParsel(id);
      this.detail.set({ s: 'ok', d });
      this.njopBaru = Number(d.njop_per_m2);
    } catch (e) { this.detail.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  async simpanNjop() {
    if (this.idTerpilih === null || this.njopBaru === null) return;
    this.menyimpan.set(true); this.pesanSimpan.set(''); this.galatSimpan.set(false);
    try {
      const d = await this.api.ubahNjop(this.idTerpilih, Number(this.njopBaru), this.pengguna.trim());
      this.detail.set({ s: 'ok', d });
      this.pesanSimpan.set('Tersimpan. Perubahan tercatat di jejak audit.');
      this.muatAudit(); this.muatParsel();
    } catch (e) { this.galatSimpan.set(true); this.pesanSimpan.set(pesanGalat(e)); }
    finally { this.menyimpan.set(false); }
  }

  async muatMutu() {
    try { this.mutu.set({ s: 'ok', d: await this.api.mutu() }); }
    catch (e) { this.mutu.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  async segarkanMutu() {
    this.mutu.set(memuat());
    try { this.mutu.set({ s: 'ok', d: await this.api.segarkanMutu() }); }
    catch (e) { this.mutu.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  async muatAudit() {
    try { this.audit.set({ s: 'ok', d: await this.api.audit(10) }); }
    catch (e) { this.audit.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  async muatKinerja() {
    try { this.kinerja.set({ s: 'ok', d: await this.api.kinerja() }); }
    catch (e) { this.kinerja.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  /** Mengurai kolom_berubah ({kolom:{lama,baru}}) hanya untuk ditampilkan. */
  ubahan(a: Obj): { kolom: string; lama: string; baru: string }[] {
    const k = a.kolom_berubah ?? {};
    return Object.keys(k).map(n => ({ kolom: n, lama: String(k[n].lama ?? '∅'), baru: String(k[n].baru ?? '∅') }));
  }
}
