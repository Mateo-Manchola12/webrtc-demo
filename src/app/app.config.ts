import {
  type ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core'
import { provideClientHydration } from '@angular/platform-browser'
import { provideRouter, withComponentInputBinding } from '@angular/router'
import { routes } from './app.routes'
import { WebrtcService } from './services/webrtc.service'

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideClientHydration(),
    // Inicializamos WebrtcService al arrancar la app para que sus listeners de Socket.IO
    // (especialmente `offer`) ya estén registrados antes de navegar a la ruta lazy `CallPage`.
    provideAppInitializer(() => {
      inject(WebrtcService)
    }),
  ],
}
