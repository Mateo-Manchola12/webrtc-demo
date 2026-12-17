import { inject, Injectable, signal } from '@angular/core'
import { SocketService } from './socket.service'
import { WebrtcService } from './webrtc.service'

/** Modelo de un mensaje mostrado en el panel de chat de la sala. */
export interface ChatMessage {
  id: number
  sender: 'local' | 'remote' | 'system'
  text: string
  time: Date
}

/**
 * Servicio encargado de gestionar el historial de mensajes del chat.
 *
 * Combina dos fuentes:
 * - **Socket.IO (`SocketService`)**: avisos de sistema cuando alguien entra o sale de la sala.
 * - **WebRTC (`WebrtcService` · `RTCDataChannel`)**: mensajes reales enviados y recibidos P2P
 *   directamente entre los dos navegadores sin pasar por el servidor.
 */
@Injectable({
  providedIn: 'root',
})
export class MessageService {
  private readonly socketService = inject(SocketService)
  private readonly webrtcService = inject(WebrtcService)
  private nextId = 1

  /** Lista reactiva de mensajes del chat actual. */
  private readonly _messages = signal<ChatMessage[]>([])
  readonly messages = this._messages.asReadonly()

  /** Indica si el `RTCDataChannel` P2P está abierto y listo para enviar mensajes. */
  readonly canSend = this.webrtcService.dataChannelOpen

  constructor() {
    this.registerSocketEvents()
    this.registerDataChannelEvents()
  }

  /**
   * Suscribe los avisos de sala de Socket.IO para mostrar mensajes de sistema
   * cuando la otra persona se une o abandona la sala.
   */
  private registerSocketEvents(): void {
    const socket = this.socketService.socket()
    if (!socket) return

    socket.on('peer-joined', () => {
      this.addMessage('system', 'Una nueva persona se ha unido a la sala.')
    })

    socket.on('peer-left', () => {
      this.addMessage('system', 'La otra persona ha salido de la sala.')
    })
  }

  /**
   * Suscribe la recepción de mensajes de texto P2P desde `WebrtcService` (`RTCDataChannel`)
   * y los añade al historial como mensajes remotos.
   */
  private registerDataChannelEvents(): void {
    this.webrtcService.onChatMessage((text) => {
      this.addRemoteMessage(text)
    })
  }

  /**
   * Envía un mensaje de texto al otro participante a través del `RTCDataChannel` P2P
   * y, si el envío tuvo éxito, lo añade al historial local.
   *
   * @param text Texto introducido por el usuario.
   * @returns `true` si el mensaje se envió por WebRTC; `false` si estaba vacío o el canal cerrado.
   */
  sendMessage(text: string): boolean {
    const trimmed = text.trim()
    if (!trimmed) return false

    const sent = this.webrtcService.sendChatMessage(trimmed)
    if (!sent) return false

    this.addMessage('local', trimmed)
    return true
  }

  /**
   * Añade al historial un mensaje recibido desde el otro peer a través del `RTCDataChannel`.
   *
   * @param text Texto recibido del participante remoto.
   */
  addRemoteMessage(text: string): void {
    this.addMessage('remote', text)
  }

  /** Vacía el historial de mensajes (se llama al salir de la sala). */
  clearMessages(): void {
    this._messages.set([])
  }

  /** Helper interno para añadir cualquier mensaje tipado al signal `_messages`. */
  private addMessage(sender: ChatMessage['sender'], text: string): void {
    this._messages.update((messages) => [
      ...messages,
      {
        id: this.nextId++,
        sender,
        text,
        time: new Date(),
      },
    ])
  }
}
