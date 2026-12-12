import type { Routes } from '@angular/router';
import { roleGuard } from './core/role.guard';

const shell = () => import('./layout/app-shell').then((m) => m.AppShell);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Anmeldung – PrioDrop',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: 'arzt',
    loadComponent: shell,
    canActivate: [roleGuard],
    data: { role: 'arzt' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'kalender' },
      {
        path: 'kalender',
        title: 'OP-Kalender – PrioDrop',
        loadComponent: () => import('./pages/arzt/kalender').then((m) => m.Kalender),
      },
      {
        path: 'neu',
        title: 'Neue Blutanfrage – PrioDrop',
        loadComponent: () => import('./pages/arzt/neue-anfrage').then((m) => m.NeueAnfrage),
      },
      {
        path: 'anfragen',
        title: 'Meine Anfragen – PrioDrop',
        loadComponent: () => import('./pages/arzt/anfragen').then((m) => m.Anfragen),
      },
    ],
  },
  {
    path: 'bestand',
    loadComponent: shell,
    canActivate: [roleGuard],
    data: { role: 'personal' },
    children: [
      {
        path: '',
        title: 'Blutbestand – PrioDrop',
        loadComponent: () => import('./pages/bestand/bestand').then((m) => m.Bestand),
      },
    ],
  },
  {
    path: 'chefarzt',
    loadComponent: shell,
    canActivate: [roleGuard],
    data: { role: 'chefarzt' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'offen' },
      {
        path: 'offen',
        title: 'Offene Aufträge – PrioDrop',
        loadComponent: () => import('./pages/chefarzt/offen').then((m) => m.Offen),
      },
      {
        path: 'abgeschlossen',
        title: 'Abgeschlossene Aufträge – PrioDrop',
        loadComponent: () => import('./pages/chefarzt/abgeschlossen').then((m) => m.Abgeschlossen),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
