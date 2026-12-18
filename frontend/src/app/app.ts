import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
  <div class="cangkang">
    <nav class="samping">
      <div class="merek">SIG-Sejahtera<small>Dasbor Spasial Toko Sejahtera Lumajang</small></div>
      <a routerLink="/" routerLinkActive="aktif" [routerLinkActiveOptions]="{ exact: true }">Layar 1 · Dasbor Operasional</a>
      <a routerLink="/parsel" routerLinkActive="aktif">Layar 2 · Parsel, Mutu, Audit</a>
    </nav>
    <main class="isi"><router-outlet /></main>
  </div>`,
})
export class App {}
