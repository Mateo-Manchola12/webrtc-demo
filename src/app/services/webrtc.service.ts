import { isPlatformBrowser } from '@angular/common'
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core'
import type { IceCandidatePayload, SessionDescriptionPayload } from '../../shared/signaling.types'
import { RTC_CONFIG } from '../config/webrtc.config'
import { RoomService } from './room.service'
import { SocketService } from './socket.service'

/** Nombre identificador del canal de datos WebRTC (`RTCDataChannel`) usado para el chat P2P. */
const CHAT_CHANNEL_LABEL = 'chat'

/**
 * Servicio encargado de gestionar la conexión WebRTC (`RTCPeerConnection`)
 * y coordinar el intercambio de señalización a través de Socket.IO.
 *
 * Flujo completo de señalización entre los dos participantes (Creador vs Invitado):
 * 1. El invitado entra a la sala -> el servidor avisa al creador con `peer-joined`.
 * 2. El creador llama a `createOffer()`, guarda su `localDescription` y emite `offer`.
 * 3. El invitado recibe `offer` -> guarda `remoteDescription`, crea `answer` y lo emite.
 * 4. El creador recibe `answer` -> guarda `remoteDescription` cerrando la negociación SDP.
 * 5. En paralelo, ambos intercambian rutas de red con `sendIceCandidate()` / `handleIceCandidate()`.
 * 6. Cuando el stream local llega tarde (por permisos de cámara), se renegocia automáticamente.
 * 7. Si alguien sale, el servidor emite `peer-left` y cerramos la conexión con `closeConnection()`.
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

  /** Canal de datos WebRTC (`RTCDataChannel`) por el que viajan los mensajes de chat P2P. */
  private chatChannel: RTCDataChannel | null = null

  /** Suscriptores que escuchan cada mensaje de texto recibido por el `RTCDataChannel`. */
  private readonly chatMessageListeners = new Set<(text: string) => void>()

  /** Stream de cámara y micrófono del usuario local que enviaremos al otro peer. */
  private localStream: MediaStream | null = null

  /**
   * Cola temporal de candidatos ICE recibidos antes de haber aplicado `setRemoteDescription()`.
   * WebRTC exige tener la descripción remota antes de llamar a `addIceCandidate()`, así que los
   * guardamos aquí y los aplicamos en cuanto `setRemoteDescription()` termina.
   */
  private pendingIceCandidates: RTCIceCandidateInit[] = []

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

  /** Indica si el `RTCDataChannel` del chat está abierto y listo para enviar mensajes P2P. */
  private readonly _dataChannelOpen = signal(false)
  readonly dataChannelOpen = this._dataChannelOpen.asReadonly()

  constructor() {
    this.registerSignalingEvents()
  }

  /**
   * Crea e inicializa una nueva `RTCPeerConnection` usando `RTC_CONFIG` (STUN/TURN)
   * y engancha los listeners básicos para seguir su ciclo de vida y recibir media remota.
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

    // [INVITADO] Se dispara cuando el creador abrió un RTCDataChannel y llega al invitado
    pc.ondatachannel = (event) => {
      console.info(`[WebRTC] DataChannel remoto recibido ("${event.channel.label}")`)
      this.setupDataChannel(event.channel)
    }

    // Si ya tenemos el stream local (cámara/micro), adjuntamos sus pistas a la nueva conexión
    this.attachLocalTracks(pc)

    return pc
  }

  /**
   * Configura un `RTCDataChannel` (tanto el creado por el creador como el recibido por el invitado)
   * conectando sus eventos de apertura, cierre, error y recepción de mensajes P2P.
   *
   * @param channel Canal de datos WebRTC que transportará los mensajes del chat.
   */
  private setupDataChannel(channel: RTCDataChannel): void {
    this.chatChannel = channel
    this._dataChannelOpen.set(channel.readyState === 'open')

    channel.onopen = () => {
      this._dataChannelOpen.set(true)
      console.info(`[WebRTC] DataChannel "${channel.label}" abierto → chat P2P listo`)
    }

    channel.onclose = () => {
      this._dataChannelOpen.set(false)
      console.info(`[WebRTC] DataChannel "${channel.label}" cerrado`)
    }

    channel.onerror = (event) => {
      console.error(`[WebRTC] Error en DataChannel "${channel.label}":`, event)
    }

    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (typeof event.data !== 'string') return

      const text = event.data
      console.info('[WebRTC] Mensaje P2P recibido por DataChannel:', text)
      for (const listener of this.chatMessageListeners) {
        listener(text)
      }
    }
  }

  /**
   * Envía un mensaje de texto directamente al otro participante mediante el `RTCDataChannel`,
   * sin pasar por el servidor de señalización Socket.IO.
   *
   * @param text Texto del mensaje a enviar.
   * @returns `true` si el canal estaba abierto y se envió correctamente; `false` en caso contrario.
   */
  sendChatMessage(text: string): boolean {
    if (this.chatChannel?.readyState !== 'open') {
      console.warn('[WebRTC] No se puede enviar el mensaje: DataChannel aún no está abierto')
      return false
    }

    this.chatChannel.send(text)
    return true
  }

  /**
   * Suscribe un callback que se ejecutará cada vez que llegue un mensaje de texto P2P
   * por el `RTCDataChannel`.
   *
   * @param listener Función que recibe el texto enviado por el otro participante.
   * @returns Función de limpieza para desuscribir el callback si se deja de necesitar.
   */
  onChatMessage(listener: (text: string) => void): () => void {
    this.chatMessageListeners.add(listener)
    return () => {
      this.chatMessageListeners.delete(listener)
    }
  }

  /**
   * Registra (o limpia) el `MediaStream` local de cámara y micrófono que se enviará por WebRTC.
   *
   * Si la `RTCPeerConnection` ya estaba negociada cuando llega el stream (por ejemplo, cuando el
   * invitado tarda unos segundos en aceptar el permiso de cámara), adjunta las pistas nuevas y
   * dispara una renegociación para que el otro peer empiece a recibir el vídeo y audio.
   *
   * @param stream Stream obtenido con `getUserMedia()`, o `null` al liberar la cámara.
   */
  setLocalStream(stream: MediaStream | null): void {
    this.localStream = stream

    if (!stream || !this.peerConnection) return

    const addedTracks = this.attachLocalTracks(this.peerConnection)

    // Si añadimos pistas nuevas sobre una conexión ya negociada, enviamos un nuevo Offer
    if (addedTracks > 0 && this.peerConnection.signalingState === 'stable' && this.peerConnection.remoteDescription) {
      void this.renegotiate()
    }
  }

  /**
   * Añade a la `RTCPeerConnection` todas las pistas (`video` y `audio`) del `localStream`
   * usando `pc.addTrack(track, stream)` para que viajen hacia el otro participante.
   *
   * Comprueba los senders existentes para no añadir la misma pista dos veces.
   *
   * @param pc Conexión WebRTC destino donde registrar las pistas locales.
   * @returns Número de pistas nuevas añadidas a la conexión.
   */
  private attachLocalTracks(pc: RTCPeerConnection): number {
    if (!this.localStream) return 0

    const existingTracks = new Set(pc.getSenders().map((sender) => sender.track))
    let addedCount = 0

    for (const track of this.localStream.getTracks()) {
      if (existingTracks.has(track)) continue

      pc.addTrack(track, this.localStream)
      addedCount++
      console.info(`[WebRTC] Track local añadido a RTCPeerConnection (${track.kind})`)
    }

    return addedCount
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
      void this.createOffer()
    })

    // 2. Lo recibe el INVITADO (o cualquier peer ante una renegociación) cuando llega un Offer SDP
    socket.on('offer', (payload) => {
      console.info(`[WebRTC] 3. Evento "offer" recibido de la sala ${payload.roomCode}`)
      void this.handleOffer(payload)
    })

    // 3. Lo recibe quien envió el Offer cuando el otro peer responde con su Answer SDP
    socket.on('answer', (payload) => {
      console.info(`[WebRTC] 5. Evento "answer" recibido de la sala ${payload.roomCode}`)
      void this.handleAnswer(payload)
    })

    // 4. Lo reciben AMBOS cada vez que el otro peer descubre una ruta de red (ICE)
    socket.on('ice-candidate', (payload) => {
      void this.handleIceCandidate(payload)
    })

    // 5. Lo recibe el peer restante cuando la otra persona sale o se desconecta
    socket.on('peer-left', ({ peerId }) => {
      console.info(`[WebRTC] Evento "peer-left" recibido (peerId: ${peerId}) → cerrando conexión`)
      this.closeConnection()
    })
  }

  /**
   * [CREADOR] Inicia la negociación WebRTC creando la `RTCPeerConnection`, generando el
   * Offer SDP real, aplicándolo como descripción local y enviándolo al invitado por Socket.IO.
   *
   * `offerToReceiveAudio` y `offerToReceiveVideo` aseguran que podamos recibir el vídeo y audio
   * remoto incluso si este navegador no tiene cámara o el usuario denegó permisos.
   */
  async createOffer(): Promise<void> {
    const roomCode = this.roomService.room()
    const socket = this.socketService.socket()
    if (!roomCode || !socket) return

    const pc = this.initPeerConnection()
    if (!pc) return

    try {
      // [CREADOR] Creamos el DataChannel ANTES de `createOffer()` para que el SDP incluya
      // la sección de datos (`m=application` / SCTP) desde el primer intercambio.
      const channel = pc.createDataChannel(CHAT_CHANNEL_LABEL)
      this.setupDataChannel(channel)

      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      })

      // Guardar el Offer localmente dispara la búsqueda de candidatos ICE (`pc.onicecandidate`)
      await pc.setLocalDescription(offer)

      console.info(`[WebRTC] 2. Emitiendo "offer" SDP real a la sala ${roomCode}`)
      socket.emit('offer', { roomCode, sdp: offer })
    } catch (error) {
      console.error('[WebRTC] Error al crear o enviar el Offer:', error)
    }
  }

  /**
   * [AMBOS] Reenvía un nuevo Offer sobre la `RTCPeerConnection` ya abierta cuando se añaden
   * pistas nuevas después de la negociación inicial (por ejemplo, si la cámara tardó en activarse).
   */
  private async renegotiate(): Promise<void> {
    const roomCode = this.roomService.room()
    const socket = this.socketService.socket()
    const pc = this.peerConnection
    if (!roomCode || !socket || !pc) return

    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      })
      await pc.setLocalDescription(offer)

      console.info(`[WebRTC] Renegociando: emitiendo nuevo "offer" a la sala ${roomCode}`)
      socket.emit('offer', { roomCode, sdp: offer })
    } catch (error) {
      console.error('[WebRTC] Error durante la renegociación:', error)
    }
  }

  /**
   * [INVITADO / RENEGOCIACIÓN] Procesa un Offer SDP entrante, aplica la descripción remota,
   * vacía los candidatos ICE que hubieran llegado antes, genera el Answer SDP y lo envía de vuelta.
   *
   * Si ya existe una `RTCPeerConnection` abierta (renegociación), la reutiliza en lugar de reiniciarla.
   *
   * @param payload Código de sala y descripción SDP recibidos desde el otro peer.
   */
  async handleOffer(payload: SessionDescriptionPayload): Promise<void> {
    const socket = this.socketService.socket()
    if (!socket) return

    // Reutilizamos la conexión si ya existe (renegociación) o creamos una nueva en el primer Offer
    const pc = this.peerConnection ?? this.initPeerConnection()
    if (!pc) return

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))

      // Aplicamos cualquier candidato ICE que haya llegado antes que este Offer
      await this.flushPendingIceCandidates()

      const answer = await pc.createAnswer()
      // Guardar el Answer localmente dispara la búsqueda de candidatos ICE en el invitado
      await pc.setLocalDescription(answer)

      console.info(`[WebRTC] 4. Offer aplicado → emitiendo "answer" SDP real a la sala ${payload.roomCode}`)
      socket.emit('answer', { roomCode: payload.roomCode, sdp: answer })
    } catch (error) {
      console.error('[WebRTC] Error al procesar el Offer o crear el Answer:', error)
    }
  }

  /**
   * [CREADOR] Procesa el Answer SDP devuelto por el otro peer para completar la negociación SDP
   * y aplica los candidatos ICE pendientes que hayan llegado mientras esperaba la respuesta.
   *
   * @param payload Código de sala y descripción SDP de respuesta.
   */
  async handleAnswer(payload: SessionDescriptionPayload): Promise<void> {
    const pc = this.peerConnection
    if (!pc) return

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
      await this.flushPendingIceCandidates()

      console.info(`[WebRTC] 6. Answer aplicado de la sala ${payload.roomCode} → negociación SDP completada`)
    } catch (error) {
      console.error('[WebRTC] Error al aplicar el Answer:', error)
    }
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
   * [AMBOS] Recibe un candidato ICE enviado por el otro peer y lo añade a la conexión.
   *
   * Si todavía no hemos ejecutado `setRemoteDescription()`, el candidato se guarda en
   * `pendingIceCandidates` para aplicarlo en cuanto el SDP remoto esté listo.
   *
   * @param payload Código de sala y candidato ICE remoto.
   */
  async handleIceCandidate(payload: IceCandidatePayload): Promise<void> {
    const pc = this.peerConnection

    // Si aún no hay conexión o descripción remota, encolamos el candidato para no provocar errores
    if (!pc?.remoteDescription) {
      this.pendingIceCandidates.push(payload.candidate)
      console.info('[WebRTC] Candidato ICE encolado (esperando remoteDescription)')
      return
    }

    try {
      await pc.addIceCandidate(new RTCIceCandidate(payload.candidate))
      console.info('[WebRTC] Candidato ICE remoto añadido')
    } catch (error) {
      console.error('[WebRTC] Error al añadir candidato ICE:', error)
    }
  }

  /**
   * Aplica todos los candidatos ICE que quedaron en cola antes de que `remoteDescription`
   * estuviera disponible, y vacía la cola inmediatamente.
   */
  private async flushPendingIceCandidates(): Promise<void> {
    const pc = this.peerConnection
    if (!pc || this.pendingIceCandidates.length === 0) return

    const candidates = this.pendingIceCandidates
    this.pendingIceCandidates = []

    for (const candidate of candidates) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate))
        console.info('[WebRTC] Candidato ICE encolado aplicado')
      } catch (error) {
        console.error('[WebRTC] Error al aplicar candidato ICE encolado:', error)
      }
    }
  }

  /**
   * Cierra la `RTCPeerConnection` activa, desengancha sus callbacks y libera recursos.
   *
   * Limpiar los callbacks antes de `close()` evita recibir eventos tardíos de una
   * conexión que ya hemos dado por terminada.
   */
  closeConnection(): void {
    this.pendingIceCandidates = []

    if (this.chatChannel) {
      this.chatChannel.onopen = null
      this.chatChannel.onclose = null
      this.chatChannel.onerror = null
      this.chatChannel.onmessage = null
      this.chatChannel.close()
      this.chatChannel = null
    }
    this._dataChannelOpen.set(false)

    if (!this.peerConnection) return

    this.peerConnection.onicecandidate = null
    this.peerConnection.onconnectionstatechange = null
    this.peerConnection.oniceconnectionstatechange = null
    this.peerConnection.ontrack = null
    this.peerConnection.ondatachannel = null
    this.peerConnection.close()
    this.peerConnection = null

    this._remoteStream.set(null)
    this._connectionState.set('closed')
    this._iceConnectionState.set('closed')

    console.info('[WebRTC] RTCPeerConnection cerrada y limpiada')
  }
}
