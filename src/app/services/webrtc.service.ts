import { isPlatformBrowser } from '@angular/common'
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core'
import { RTC_CONFIG } from '../config/webrtc.config'

/**
 * Servicio encargado de gestionar la conexión WebRTC (`RTCPeerConnection`).
 *
 * En este paso nos centramos únicamente en el ciclo de vida de la conexión:
 * - Crearla con nuestra configuración ICE (STUN/TURN) definida en `RTC_CONFIG`.
 * - Observar sus cambios de estado (`connectionState` e `iceConnectionState`).
 * - Cerrarla y limpiar sus recursos correctamente al terminar.
 */
@Injectable({
  providedIn: 'root',
})
export class WebrtcService {
  /** Comprueba si estamos en el navegador (en SSR `RTCPeerConnection` no existe). */
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID))

  /** Instancia activa de la conexión P2P con el otro participante, o `null` si no hay ninguna. */
  private peerConnection: RTCPeerConnection | null = null

  /**
   * Estado general de la conexión WebRTC:
   * `new` -> `connecting` -> `connected` (o `disconnected` / `failed` / `closed`).
   */
  private readonly _connectionState = signal<RTCPeerConnectionState>('new')
  readonly connectionState = this._connectionState.asReadonly()

  /**
   * Estado específico de la negociación ICE (búsqueda y comprobación de rutas de red):
   * `new` -> `checking` -> `connected` / `completed` (o `disconnected` / `failed` / `closed`).
   */
  private readonly _iceConnectionState = signal<RTCIceConnectionState>('new')
  readonly iceConnectionState = this._iceConnectionState.asReadonly()

  /**
   * Crea e inicializa una nueva `RTCPeerConnection` usando `RTC_CONFIG` (STUN/TURN)
   * y engancha los listeners básicos para seguir su ciclo de vida.
   *
   * - Si se ejecuta en SSR (servidor Node), devuelve `null`.
   * - Si ya existía una conexión previa, la cierra antes para no dejar conexiones huérfanas.
   *
   * @returns La instancia creada de `RTCPeerConnection`, o `null` fuera del navegador.
   */
  initPeerConnection(): RTCPeerConnection | null {
    if (!this.isBrowser) return null

    // Evitamos acumular conexiones abiertas si se reinicia una llamada
    if (this.peerConnection) {
      this.closeConnection()
    }

    // Creamos la conexión P2P con los servidores STUN/TURN configurados
    const pc = new RTCPeerConnection(RTC_CONFIG)
    this.peerConnection = pc
    this._connectionState.set(pc.connectionState)
    this._iceConnectionState.set(pc.iceConnectionState)

    console.info('[WebRTC] RTCPeerConnection creada con servidores ICE:', RTC_CONFIG.iceServers)

    // El navegador llama a este callback cada vez que descubre una ruta de red candidata (ICE)
    pc.onicecandidate = (event) => {
      if (!event.candidate) {
        // Cuando `event.candidate` es `null`, significa que terminó de buscar candidatos
        console.info('[WebRTC] Recolección de candidatos ICE finalizada')
        return
      }

      // En el Paso 3 enviaremos este candidato al otro peer a través de Socket.IO
      console.info('[WebRTC] Candidato ICE descubierto localmente:', event.candidate.candidate)
    }

    // Observamos los cambios de estado general de la conexión WebRTC
    pc.onconnectionstatechange = () => {
      this._connectionState.set(pc.connectionState)
      console.info('[WebRTC] Estado de conexión:', pc.connectionState)
    }

    // Observamos los cambios de estado de la capa ICE (conectividad de red)
    pc.oniceconnectionstatechange = () => {
      this._iceConnectionState.set(pc.iceConnectionState)
      console.info('[WebRTC] Estado ICE:', pc.iceConnectionState)
    }

    return pc
  }

  /**
   * Cierra la `RTCPeerConnection` activa, desengancha sus callbacks y libera recursos.
   *
   * Limpiar los callbacks antes de `close()` evita recibir eventos tardíos de una
   * conexión que ya hemos dado por terminada.
   */
  closeConnection(): void {
    if (!this.peerConnection) return

    this.peerConnection.onicecandidate = null
    this.peerConnection.onconnectionstatechange = null
    this.peerConnection.oniceconnectionstatechange = null
    this.peerConnection.close()
    this.peerConnection = null

    this._connectionState.set('closed')
    this._iceConnectionState.set('closed')

    console.info('[WebRTC] RTCPeerConnection cerrada y limpiada')
  }
}
