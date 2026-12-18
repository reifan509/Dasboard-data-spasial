import { Routes } from '@angular/router';
import { Dasbor } from './dasbor';
import { Parsel } from './parsel';

export const routes: Routes = [
  { path: '', component: Dasbor, title: 'Dasbor Wilayah · SIG-Sejahtera' },
  { path: 'parsel', component: Parsel, title: 'Pemetaan Parsel · SIG-Sejahtera' },
  { path: '**', redirectTo: '' },
];
