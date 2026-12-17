import type { Routes } from '@angular/router'

export const routes: Routes = [
  {
    path: ':roomCode',
    loadComponent: () => import('./pages/call.page').then((m) => m.CallPage),
  },
  {
    path: '',
    loadComponent: () => import('./pages/main.page').then((m) => m.MainPage),
  },
]
