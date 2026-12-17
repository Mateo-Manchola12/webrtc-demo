import { Injectable } from '@angular/core'

/**
 * Punto de partida para la implementación de WebRTC (Hitos 1, 2 y 3):
 * - Configuración de RTCPeerConnection (STUN/TURN) y señalización (Offer/Answer/ICE)
 * - Conexión de streams locales y remotos (cámara y micrófono)
 * - Chat P2P mediante RTCDataChannel
 */
@Injectable({
  providedIn: 'root',
})
export class WebrtcService {}
