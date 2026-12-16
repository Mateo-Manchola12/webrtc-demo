import type { Routes } from '@angular/router'

export const routes: Routes = [
  {
    path: 'create-room',
    loadComponent: () => import('./pages/create-room.page').then((m) => m.CreateRoomPage),
  },
  {
    path: 'call',
    loadComponent: () => import('./pages/call.page').then((m) => m.CallPage),
  },
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'create-room',
  },
]
