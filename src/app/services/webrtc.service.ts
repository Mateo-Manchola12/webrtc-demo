import { isPlatformBrowser } from '@angular/common'
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core'
import type { IceCandidatePayload, SessionDescriptionPayload } from '../../shared/signaling.types'
import { RTC_CONFIG } from '../config/webrtc.config'
import { RoomService } from './room.service'
import { SocketService } from './socket.service'

/**
 * Servicio encargado de gestionar la conexión WebRTC (`RTCPeerConnection`)
 * y coordinar el intercambio de señalización a través de Socket.IO.
 *
 * Flujo completo de señalización entre los dos participantes (Creador vs Invitado):
 * 1. El invitado entra a la sala -> el servidor avisa al creador con `peer-joined`.
 * 2. El creador llama a `createOffer()` y emite `offer` hacia la sala.
 * 3. El invitado recibe `offer` -> llama a `handleOffer()` y emite `answer`.
 * 4. El creador recibe `answer` -> llama a `handleAnswer()` para cerrar la negociación SDP.
 * 5. En paralelo, ambos intercambian rutas de red con `sendIceCandidate()` / `handleIceCandidate()`.
 * 6. Si alguien sale, el servidor emite `peer-left` y llamamos a `closeConnection()`.
 */
@Injectable({
  providedIn: 'root',
})
export class WebrtcService {
  /** Comprueba si estamos en el navegador (en SSR `RTCPeerConnection` no existe). */
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly socketService = inject(SocketService)
  private readonly roomService = inject(RoomService)

  /** Instancia activa de la conexión P2P con el otro participante, o `null` si no hay ninguna. */
  private peerConnection: RTCPeerConnection | null = null

  /** Stream de cámara y micrófono del usuario local que enviaremos al otro peer. */
  private localStream: MediaStream | null = null

  /**
   * Stream remoto (vídeo y audio) recibido desde el otro participante a través de `pc.ontrack`.
   * La interfaz (`CallPage`) se suscribirá a esta señal para pintarlo en `<video #remoteVideo>`.
   */
  private readonly _remoteStream = signal<MediaStream | null>(null)
  readonly remoteStream = this._remoteStream.asReadonly()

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

  constructor() {
    this.registerSignalingEvents()
  }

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

      // Reenviamos cada candidato descubierto al otro peer mediante Socket.IO
      this.sendIceCandidate(event.candidate.toJSON())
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

    // Se dispara cuando empiezan a llegar pistas de audio o vídeo desde el otro participante
    pc.ontrack = (event) => {
      console.info(`[WebRTC] Track remoto recibido (${event.track.kind})`)

      const stream = event.streams.at(0)
      if (stream) {
        this._remoteStream.set(stream)
        return
      }

      // Respaldo: si el peer remoto envió pistas sin un MediaStream contenedor, agrupamos los tracks
      const currentTracks = this._remoteStream()?.getTracks() ?? []
      this._remoteStream.set(new MediaStream([...currentTracks, event.track]))
    }

    // Si ya tenemos el stream local (cámara/micro), adjuntamos sus pistas a la nueva conexión
    this.attachLocalTracks(pc)

    return pc
  }

  /**
   * Registra (o limpia) el `MediaStream` local de cámara y micrófono que se enviará por WebRTC.
   *
   * Si la `RTCPeerConnection` ya estaba creada cuando llega el stream (por ejemplo, si el
   * usuario tardó unos segundos en aceptar el permiso de cámara), adjunta sus tracks al momento.
   *
   * @param stream Stream obtenido con `getUserMedia()`, o `null` al liberar la cámara.
   */
  setLocalStream(stream: MediaStream | null): void {
    this.localStream = stream

    if (stream && this.peerConnection) {
      this.attachLocalTracks(this.peerConnection)
    }
  }

  /**
   * Añade a la `RTCPeerConnection` todas las pistas (`video` y `audio`) del `localStream`
   * usando `pc.addTrack(track, stream)` para que viajen hacia el otro participante.
   *
   * Comprueba los senders existentes para no añadir la misma pista dos veces.
   *
   * @param pc Conexión WebRTC destino donde registrar las pistas locales.
   */
  private attachLocalTracks(pc: RTCPeerConnection): void {
    if (!this.localStream) return

    const existingTracks = new Set(pc.getSenders().map((sender) => sender.track))

    for (const track of this.localStream.getTracks()) {
      if (existingTracks.has(track)) continue

      pc.addTrack(track, this.localStream)
      console.info(`[WebRTC] Track local añadido a RTCPeerConnection (${track.kind})`)
    }
  }

  /**
   * Registra los listeners de Socket.IO para todos los eventos de señalización WebRTC.
   *
   * Se ejecuta una única vez en el constructor y delega cada evento en su método
   * correspondiente para mantener separado el transporte (Socket.IO) de la lógica WebRTC.
   */
  private registerSignalingEvents(): void {
    const socket = this.socketService.socket()
    if (!socket) return

    // 1. Lo recibe el CREADOR cuando entra la segunda persona a la sala
    socket.on('peer-joined', ({ peerId }) => {
      console.info(`[WebRTC] 1. Evento "peer-joined" recibido (peerId: ${peerId}) → iniciando oferta`)
      this.createOffer()
    })

    // 2. Lo recibe el INVITADO cuando el creador le envía su Offer SDP
    socket.on('offer', (payload) => {
      console.info(`[WebRTC] 3. Evento "offer" recibido de la sala ${payload.roomCode}`)
      this.handleOffer(payload)
    })

    // 3. Lo recibe el CREADOR cuando el invitado responde con su Answer SDP
    socket.on('answer', (payload) => {
      console.info(`[WebRTC] 5. Evento "answer" recibido de la sala ${payload.roomCode}`)
      this.handleAnswer(payload)
    })

    // 4. Lo reciben AMBOS cada vez que el otro peer descubre una ruta de red (ICE)
    socket.on('ice-candidate', (payload) => {
      console.info(`[WebRTC] Evento "ice-candidate" recibido de la sala ${payload.roomCode}`)
      this.handleIceCandidate(payload)
    })

    // 5. Lo recibe el peer restante cuando la otra persona sale o se desconecta
    socket.on('peer-left', ({ peerId }) => {
      console.info(`[WebRTC] Evento "peer-left" recibido (peerId: ${peerId}) → cerrando conexión`)
      this.closeConnection()
    })
  }

  /**
   * [CREADOR] Inicia la negociación WebRTC preparando la conexión y enviando un Offer SDP.
   *
   * Estado actual (Placeholder):
   * Crea la `RTCPeerConnection` y emite un `offer` vacío para comprobar que la cadena
   * de señalización entre ambos navegadores funciona antes de añadir audio/vídeo real.
   */
  createOffer(): void {
    const roomCode = this.roomService.room()
    const socket = this.socketService.socket()
    if (!roomCode || !socket) return

    this.initPeerConnection()

    // TODO (Hito 2): Sustituir el placeholder por la creación real del Offer SDP:
    //   const offer = await pc.createOffer()
    //   await pc.setLocalDescription(offer)
    const placeholderOffer: RTCSessionDescriptionInit = { type: 'offer', sdp: '' }

    console.info(`[WebRTC] 2. Emitiendo evento "offer" (placeholder) a la sala ${roomCode}`)
    socket.emit('offer', { roomCode, sdp: placeholderOffer })
  }

  /**
   * [INVITADO] Recibe el Offer SDP del creador, prepara su conexión y responde con un Answer SDP.
   *
   * Estado actual (Placeholder):
   * Crea la `RTCPeerConnection` y emite un `answer` vacío para completar el recorrido
   * de prueba del intercambio de eventos.
   *
   * @param payload Código de sala y descripción SDP recibidos desde el creador.
   */
  handleOffer(payload: SessionDescriptionPayload): void {
    const socket = this.socketService.socket()
    if (!socket) return

    this.initPeerConnection()

    // TODO (Hito 2): Sustituir el placeholder por el procesamiento real del Offer y creación del Answer:
    //   await pc.setRemoteDescription(payload.sdp)
    //   const answer = await pc.createAnswer()
    //   await pc.setLocalDescription(answer)
    const placeholderAnswer: RTCSessionDescriptionInit = { type: 'answer', sdp: '' }

    console.info(
      `[WebRTC] 4. Procesado "${payload.sdp.type}" → emitiendo evento "answer" (placeholder) a la sala ${payload.roomCode}`,
    )
    socket.emit('answer', { roomCode: payload.roomCode, sdp: placeholderAnswer })
  }

  /**
   * [CREADOR] Recibe el Answer SDP devuelto por el invitado para completar la negociación SDP.
   *
   * Estado actual (Placeholder):
   * Solo registra en consola que el `answer` llegó correctamente cerrando el ciclo base.
   *
   * @param payload Código de sala y descripción SDP de respuesta del invitado.
   */
  handleAnswer(payload: SessionDescriptionPayload): void {
    // TODO (Hito 2): Guardar la descripción remota en nuestra RTCPeerConnection:
    //   await this.peerConnection?.setRemoteDescription(payload.sdp)
    console.info(
      `[WebRTC] 6. Procesado "${payload.sdp.type}" de la sala ${payload.roomCode} → flujo base completado (placeholder)`,
    )
  }

  /**
   * [AMBOS] Envía al otro participante un candidato ICE descubierto localmente.
   *
   * Se llama automáticamente desde `pc.onicecandidate` cuando el navegador descubre
   * una IP/puerto alcanzable (mediante red local, STUN o TURN).
   *
   * @param candidate Candidato ICE serializado listo para viajar por Socket.IO.
   */
  sendIceCandidate(candidate: RTCIceCandidateInit): void {
    const roomCode = this.roomService.room()
    const socket = this.socketService.socket()
    if (!roomCode || !socket) return

    console.info(`[WebRTC] Emitiendo "ice-candidate" a la sala ${roomCode}`)
    socket.emit('ice-candidate', { roomCode, candidate })
  }

  /**
   * [AMBOS] Recibe un candidato ICE enviado por el otro peer para añadirlo a la conexión.
   *
   * Estado actual (Placeholder):
   * Registra en consola la llegada del candidato; en el Hito 2 se pasará a `addIceCandidate()`.
   *
   * @param payload Código de sala y candidato ICE remoto.
   */
  handleIceCandidate(payload: IceCandidatePayload): void {
    // TODO (Hito 2): Añadir el candidato a nuestra RTCPeerConnection:
    //   await this.peerConnection?.addIceCandidate(payload.candidate)
    console.info('[WebRTC] Candidato ICE recibido (placeholder):', payload.candidate)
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
    this.peerConnection.ontrack = null
    this.peerConnection.close()
    this.peerConnection = null

    this._remoteStream.set(null)
    this._connectionState.set('closed')
    this._iceConnectionState.set('closed')

    console.info('[WebRTC] RTCPeerConnection cerrada y limpiada')
  }
}
