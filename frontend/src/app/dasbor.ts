import { AfterViewInit, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { Chart, registerables } from 'chart.js';
import { ApiService, Muat, Obj, memuat, pesanGalat } from './api.service';
import { angka, meter, miliar, rupiah, rupiahRingkas } from './format';
import { RAMP_BIRU, bboxPeta, buatPeta, lapisDasar, warnaKelas, warnaNjop } from './peta';

Chart.register(...registerables);

type NamaLapisan = 'wilayah' | 'zona' | 'parsel' | 'titik' | 'gudang' | 'knn';

@Component({
  selector: 'app-dasbor',
  imports: [FormsModule],
  template: `
  <header class="judul">
    <div><h1>Dasbor Wilayah</h1>
      <span class="sub">{{ angka(kpi().d?.kiriman) }} titik pengiriman · {{ kpi().d?.jumlah_wilayah ?? '–' }} wilayah · {{ kpi().d?.jumlah_gudang ?? '–' }} gudang</span></div>
    <form class="filter" (submit)="$event.preventDefault(); terapkan()">
      <label>Dari <input type="date" name="dari" [(ngModel)]="dari"></label>
      <label>Sampai <input type="date" name="sampai" [(ngModel)]="sampai"></label>
      <button class="btn" type="submit">Terapkan</button>
    </form>
  </header>

  <!-- F-1 KPI -->
  <section class="kpi">
    @switch (kpi().s) {
      @case ('muat') { <div class="kartu state">Memuat KPI…</div> }
      @case ('galat') { <div class="kartu state galat">{{ kpi().e }} <button class="btn kecil" (click)="muatKpi()">Coba lagi</button></div> }
      @default {
        <div class="kartu"><small>TOTAL OMZET</small><b>{{ rupiahRingkas(kpi().d.omzet) }}</b></div>
        <div class="kartu"><small>KIRIMAN</small><b>{{ angka(kpi().d.kiriman) }}</b><em>{{ kpi().d.jumlah_wilayah }} wilayah · {{ kpi().d.jumlah_gudang }} gudang</em></div>
        <div class="kartu"><small>PELANGGAN AKTIF</small><b>{{ angka(kpi().d.pelanggan_aktif) }}</b><em>dari {{ angka(kpi().d.pelanggan_terdaftar) }} terdaftar</em></div>
        <div class="kartu peringatan"><small>DI LUAR JANGKAUAN {{ angka(kpi().d.radius_m / 1000) }} KM</small><b>{{ angka(kpi().d.luar_jangkauan) }}</b>
          <em>{{ angka(kpi().d.persen_luar_jangkauan, 1) }}% dari total kiriman</em></div>
        <div class="kartu peringatan"><small>ANOMALI LOKASI</small><b>{{ angka(kpi().d.anomali_lokasi) }}</b><em>titik di luar batas wilayahnya</em></div>
      }
    }
  </section>

  <section class="grid-utama">
    <!-- F-2 + F-3 peta -->
    <div class="panel peta-panel">
      <div class="panel-kepala">Peta Koroplet Omzet per Wilayah <span class="tag">v_wilayah_spasial · ST_AsGeoJSON</span></div>
      <div class="peta-bungkus">
        <div #peta class="peta"></div>
        <div class="lapisan">
          <b>LAPISAN PETA</b>
          @for (l of daftarLapisan; track l.k) {
            <label><input type="checkbox" [checked]="aktif()[l.k]" (change)="ganti(l.k, $any($event.target).checked)"> {{ l.n }}</label>
          }
          <label><input type="checkbox" [checked]="aktif()['dasar']" (change)="ganti('dasar', $any($event.target).checked)"> Peta dasar OSM</label>
          @if (info()) { <div class="info">{{ info() }}</div> }
        </div>
        <div class="legenda"><b>Omzet</b>
          <div class="skala">@for (w of ramp; track w) { <i [style.background]="w"></i> }</div>
          <span>rendah → tinggi</span></div>
      </div>
    </div>

    <div class="kolom-kanan">
      <!-- F-4 peringkat -->
      <div class="panel">
        <div class="panel-kepala">Peringkat Wilayah <span class="tag">v_dasbor_wilayah</span></div>
        @switch (peringkat().s) {
          @case ('muat') { <div class="state">Memuat…</div> }
          @case ('galat') { <div class="state galat">{{ peringkat().e }}</div> }
          @default {
            <table><thead><tr><th>#</th><th>Wilayah</th><th class="r">Kiriman</th><th class="r">Omzet (M)</th><th>Kategori</th></tr></thead>
              <tbody>
              @for (w of peringkat().d; track w.kode_wilayah) {
                <tr><td>{{ w.peringkat }}</td><td>{{ w.nama_wilayah }}</td><td class="r">{{ angka(w.kirim) }}</td>
                  <td class="r">{{ miliar(w.omzet) }}</td>
                  <td><span class="lencana" [class.utama]="w.kategori_pasar === 'Pasar utama'" [class.kecil]="w.kategori_pasar === 'Pasar kecil'">{{ w.kategori_pasar }}</span>
                      <small class="persen">{{ angka(w.persen_nasional, 1) }}%</small></td></tr>
              } @empty { <tr><td colspan="5" class="state">Belum ada data wilayah.</td></tr> }
              </tbody></table>
          }
        }
      </div>

      <!-- F-5 zona layanan -->
      <div class="panel">
        <div class="panel-kepala">Zona Layanan Gudang <span class="tag">ST_DWithin(::geography)</span></div>
        <div class="geser">Radius <b>{{ radiusKm() }} km</b>
          <input type="range" min="5" max="30" step="1" [value]="radiusKm()" (input)="ubahRadius(+$any($event.target).value)">
          <div class="rentang"><span>5 km</span><span>15 km</span><span>30 km</span></div></div>
        @switch (zona().s) {
          @case ('muat') { <div class="state">Memuat…</div> }
          @case ('galat') { <div class="state galat">{{ zona().e }}</div> }
          @default {
            <table><thead><tr><th>Gudang</th><th class="r">Kiriman</th><th class="r">Omzet (M)</th></tr></thead><tbody>
              @for (g of zona().d.gudang; track g.id_gudang) {
                <tr><td>{{ g.nama_gudang }}</td><td class="r">{{ angka(g.kirim) }}</td><td class="r">{{ miliar(g.omzet) }}</td></tr> }
              <tr class="total"><td>Tak terlayani</td><td class="r">{{ angka(zona().d.tak_terlayani.kirim) }}</td><td class="r">{{ miliar(zona().d.tak_terlayani.omzet) }}</td></tr>
            </tbody></table>
          }
        }
      </div>
    </div>
  </section>

  <section class="grid-bawah">
    <!-- F-6 tren -->
    <div class="panel">
      <div class="panel-kepala">Tren Omzet Bulanan <span class="tag">mv_penjualan_bulanan</span>
        <select class="pilih" [(ngModel)]="tahun" (ngModelChange)="muatTren()" name="tahun">
          <option value="">Semua tahun</option><option>2025</option><option>2024</option><option>2023</option><option>2022</option></select></div>
      <div class="grafik-bungkus"><canvas #grafik></canvas>
        @if (tren().s === 'muat') { <div class="state lapis">Memuat…</div> }
        @if (tren().s === 'galat') { <div class="state galat lapis">{{ tren().e }}</div> }
        @if (tren().s === 'ok' && !tren().d?.length) { <div class="state lapis">Tidak ada data untuk periode ini.</div> }
      </div>
    </div>

    <!-- F-7 KNN -->
    <div class="panel">
      <div class="panel-kepala">Pencarian Terdekat (KNN) <span class="tag">operator &lt;-&gt; + GiST</span></div>
      @if (!knn()) { <div class="state">Klik sebuah titik pada peta untuk menemukan 5 kiriman terdekat.</div> }
      @else {
        @switch (knn()!.s) {
          @case ('muat') { <div class="state">Mencari…</div> }
          @case ('galat') { <div class="state galat">{{ knn()!.e }}</div> }
          @default {
            <table><thead><tr><th>#</th><th>ID Arsip</th><th class="r">Jarak</th><th class="r">Nilai (Rp)</th></tr></thead><tbody>
              @for (k of knn()!.d; track k.id_arsip; let i = $index) {
                <tr><td>{{ i + 1 }}</td><td>{{ k.id_arsip }} <small>({{ k.kode_wilayah }})</small></td><td class="r">{{ meter(k.jarak_m) }}</td><td class="r">{{ rupiah(k.total) }}</td></tr>
              } @empty { <tr><td colspan="4" class="state">Tidak ada hasil.</td></tr> }
            </tbody></table>
          }
        }
      }
    </div>
  </section>`,
})
export class Dasbor implements AfterViewInit, OnDestroy {
  private api = inject(ApiService);
  private petaEl = viewChild.required<ElementRef<HTMLDivElement>>('peta');
  private grafikEl = viewChild.required<ElementRef<HTMLCanvasElement>>('grafik');

  readonly angka = angka; readonly meter = meter; readonly miliar = miliar;
  readonly rupiah = rupiah; readonly rupiahRingkas = rupiahRingkas;
  readonly ramp = RAMP_BIRU;
  readonly daftarLapisan: { k: NamaLapisan; n: string }[] = [
    { k: 'wilayah', n: 'Batas wilayah' }, { k: 'gudang', n: 'Gudang' }, { k: 'zona', n: 'Zona layanan' },
    { k: 'titik', n: 'Titik kirim (klaster)' }, { k: 'parsel', n: 'Parsel' },
  ];

  kpi = signal<Muat<Obj>>(memuat());
  peringkat = signal<Muat<Obj[]>>(memuat());
  zona = signal<Muat<Obj>>(memuat());
  tren = signal<Muat<Obj[]>>(memuat());
  knn = signal<Muat<Obj[]> | null>(null);
  radiusKm = signal(15);
  info = signal('');
  aktif = signal<Record<string, boolean>>({ wilayah: true, gudang: true, zona: true, titik: false, parsel: false, dasar: true });
  dari = ''; sampai = ''; tahun = '';

  private peta!: L.Map;
  private dasar!: L.TileLayer;
  private grup = {} as Record<NamaLapisan, L.LayerGroup>;
  private chart?: Chart;
  private maxOmzet = 1;
  private token: Record<string, number> = {};
  private timer: Record<string, ReturnType<typeof setTimeout>> = {};

  async ngAfterViewInit() {
    this.peta = buatPeta(this.petaEl().nativeElement, [-7.9, 113.2], 8);
    this.dasar = lapisDasar().addTo(this.peta);
    for (const k of ['wilayah', 'zona', 'parsel', 'titik', 'gudang', 'knn'] as NamaLapisan[]) {
      this.grup[k] = L.layerGroup();
      if (this.aktif()[k] || k === 'knn') this.grup[k].addTo(this.peta);
    }
    this.peta.fitBounds([[-8.55, 111.8], [-7.0, 114.7]]);
    this.peta.on('moveend', () => this.tunda('bbox', 250, () => this.muatLapisanBbox()));
    this.peta.on('click', (e: L.LeafletMouseEvent) => this.cariTerdekat(e.latlng));

    await Promise.all([this.muatKpi(), this.muatPeringkat(), this.muatZona(), this.muatTren(), this.muatGudang()]);
    this.muatLapisanBbox();
  }

  ngOnDestroy() { this.chart?.destroy(); this.peta?.remove(); }

  private tunda(k: string, ms: number, fn: () => void) { clearTimeout(this.timer[k]); this.timer[k] = setTimeout(fn, ms); }
  private tok(k: string) { return (this.token[k] = (this.token[k] ?? 0) + 1); }
  private baru(k: string, t: number) { return this.token[k] === t; }

  // ---------- panel angka & tabel ----------
  async muatKpi() {
    this.kpi.set(memuat());
    try { this.kpi.set({ s: 'ok', d: await this.api.kpi(this.dari, this.sampai, this.radiusKm() * 1000) }); }
    catch (e) { this.kpi.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  async muatPeringkat() {
    this.peringkat.set(memuat());
    try {
      const d: Obj[] = await this.api.peringkat(this.dari, this.sampai);
      this.maxOmzet = Math.max(1, ...d.map(w => Number(w.omzet)));
      this.peringkat.set({ s: 'ok', d });
    } catch (e) { this.peringkat.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  async muatZona() {
    const t = this.tok('zona');
    try {
      const d = await this.api.zona(this.radiusKm() * 1000);
      if (!this.baru('zona', t)) return;
      this.zona.set({ s: 'ok', d });
      this.grup.zona.clearLayers();
      L.geoJSON(d.zona, { style: { color: '#f08c00', weight: 1.5, fillOpacity: 0.08, dashArray: '4 4' }, interactive: false }).addTo(this.grup.zona);
    } catch (e) { if (this.baru('zona', t)) this.zona.set({ s: 'galat', e: pesanGalat(e) }); }
  }

  async muatTren() {
    this.tren.set(memuat());
    try {
      const d: Obj[] = await this.api.tren(this.tahun);
      this.tren.set({ s: 'ok', d });
      this.gambarGrafik(d);
    } catch (e) { this.tren.set({ s: 'galat', e: pesanGalat(e) }); this.chart?.destroy(); this.chart = undefined; }
  }

  /** Kolom mv_penjualan_bulanan tidak dikunci di soal: pilih kolom label & nilai yang tersedia. */
  private gambarGrafik(d: Obj[]) {
    this.chart?.destroy(); this.chart = undefined;
    if (!d.length) return;
    const kunci = Object.keys(d[0]);
    const kLabel = ['bulan', 'periode', 'bln'].find(k => kunci.includes(k)) ?? kunci[0];
    const kNilai = ['omzet', 'total_omzet', 'nilai_penjualan', 'total_penjualan', 'nilai', 'total', 'jumlah_pesanan']
      .find(k => kunci.includes(k)) ?? kunci.find(k => k !== kLabel && typeof d[0][k] === 'number') ?? kunci[1];
    const label = (v: unknown) => String(v).slice(0, 7);
    this.chart = new Chart(this.grafikEl().nativeElement, {
      type: 'bar',
      data: { labels: d.map(r => label(r[kLabel])), datasets: [{ label: kNilai, data: d.map(r => Number(r[kNilai])), backgroundColor: '#3b82c4' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
    });
  }

  terapkan() { this.muatKpi(); this.muatPeringkat().then(() => this.muatWilayahUlang()); }

  ubahRadius(km: number) {
    this.radiusKm.set(km);
    this.tunda('radius', 300, () => { this.muatZona(); this.muatKpi(); });
  }

  // ---------- peta ----------
  ganti(k: string, nyala: boolean) {
    this.aktif.update(a => ({ ...a, [k]: nyala }));
    if (k === 'dasar') { nyala ? this.dasar.addTo(this.peta) : this.peta.removeLayer(this.dasar); return; }
    const g = this.grup[k as NamaLapisan];
    nyala ? g.addTo(this.peta) : this.peta.removeLayer(g);
    if (nyala) { k === 'gudang' ? this.muatGudang() : this.muatLapisanBbox(); }
  }

  private muatWilayahUlang() { this.muatLapisanBbox(); }

  private async muatLapisanBbox() {
    const bbox = bboxPeta(this.peta), zum = this.peta.getZoom();
    this.info.set('');
    if (this.aktif()['wilayah']) this.muatWilayah(bbox);
    if (this.aktif()['titik']) this.muatTitik(bbox, zum);
    if (this.aktif()['parsel']) this.muatParsel(bbox, zum);
  }

  private async muatWilayah(bbox: string) {
    const t = this.tok('wilayah');
    try {
      const d = await this.api.wilayahGeojson(bbox);
      if (!this.baru('wilayah', t)) return;
      this.grup.wilayah.clearLayers();
      L.geoJSON(d, {
        style: f => ({ color: '#1e3a5f', weight: 1.5, fillOpacity: 0.65,
          fillColor: warnaKelas(Number(f?.properties.omzet) / this.maxOmzet, RAMP_BIRU) }),
        onEachFeature: (f, layer) => {
          const p = f.properties;
          layer.bindTooltip(`<b>${p.nama_wilayah} (${p.kode_wilayah})</b><br>${angka(p.kirim)} kiriman · ${rupiahRingkas(p.omzet)}<br>`
            + `Peringkat ${p.peringkat} · ${angka(p.persen_nasional, 1)}% nasional`, { sticky: true });
        },
      }).addTo(this.grup.wilayah);
    } catch (e) { this.info.set(pesanGalat(e)); }
  }

  private async muatGudang() {
    try {
      const d = await this.api.gudangGeojson();
      this.grup.gudang.clearLayers();
      L.geoJSON(d, {
        pointToLayer: (_f, ll) => L.circleMarker(ll, { radius: 7, color: '#fff', weight: 2, fillColor: '#d9372a', fillOpacity: 1 }),
        onEachFeature: (f, l) => l.bindTooltip(f.properties.nama_gudang),
      }).addTo(this.grup.gudang);
    } catch (e) { this.info.set(pesanGalat(e)); }
  }

  private async muatTitik(bbox: string, zum: number) {
    const t = this.tok('titik');
    try {
      const d = await this.api.titikGeojson(bbox, zum);
      if (!this.baru('titik', t)) return;
      this.grup.titik.clearLayers();
      L.geoJSON(d, {
        pointToLayer: (f, ll) => f.properties.klaster
          ? L.circleMarker(ll, { radius: 6 + Math.min(16, Math.log10(f.properties.jumlah + 1) * 4), color: '#5b2a86', weight: 1, fillColor: '#8e5bd1', fillOpacity: 0.6 })
          : L.circleMarker(ll, { radius: 3, color: '#5b2a86', weight: 0, fillColor: '#8e5bd1', fillOpacity: 0.8 }),
        onEachFeature: (f, l) => l.bindTooltip(f.properties.klaster
          ? `${angka(f.properties.jumlah)} kiriman · ${rupiahRingkas(f.properties.omzet)}`
          : `Arsip ${f.properties.id_arsip} · ${rupiah(f.properties.total)}`),
      }).addTo(this.grup.titik);
      this.info.set(d.mode === 'klaster' ? 'Titik digugus; perbesar (zum ≥ 14) untuk titik asli.' : '');
    } catch (e) { this.info.set(pesanGalat(e)); }
  }

  private async muatParsel(bbox: string, zum: number) {
    if (zum < 12) { this.grup.parsel.clearLayers(); this.info.set('Perbesar peta (zum ≥ 12) untuk melihat parsel.'); return; }
    const t = this.tok('parsel');
    try {
      const d = await this.api.parselGeojson(bbox);
      if (!this.baru('parsel', t)) return;
      this.grup.parsel.clearLayers();
      L.geoJSON(d, {
        style: f => ({ color: '#14532d', weight: 0.4, fillOpacity: 0.7, fillColor: warnaNjop(Number(f?.properties.njop_per_m2)) }),
        onEachFeature: (f, l) => l.bindTooltip(`NOP ${f.properties.nop}<br>${rupiah(f.properties.njop_per_m2)}/m²`, { sticky: true }),
      }).addTo(this.grup.parsel);
    } catch (e) { this.info.set(pesanGalat(e)); }
  }

  private async cariTerdekat(ll: L.LatLng) {
    this.knn.set(memuat());
    this.grup.knn.clearLayers();
    L.circleMarker(ll, { radius: 7, color: '#fff', weight: 2, fillColor: '#0b7285', fillOpacity: 1 }).addTo(this.grup.knn);
    try {
      const d: Obj[] = await this.api.terdekat(ll.lng, ll.lat, 5);
      this.knn.set({ s: 'ok', d });
      for (const k of d) {
        L.polyline([ll, [k.lat, k.lon]], { color: '#0b7285', weight: 1.5, dashArray: '3 3' }).addTo(this.grup.knn);
        L.circleMarker([k.lat, k.lon], { radius: 4, color: '#0b7285', fillColor: '#74c0fc', fillOpacity: 1, weight: 1 })
          .bindTooltip(`${meter(k.jarak_m)}`).addTo(this.grup.knn);
      }
    } catch (e) { this.knn.set({ s: 'galat', e: pesanGalat(e) }); }
  }
}
