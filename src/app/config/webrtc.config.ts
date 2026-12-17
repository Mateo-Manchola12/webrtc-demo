/**
 * Configuración de servidores ICE (STUN y TURN) para WebRTC.
 *
 * - **STUN (Session Traversal Utilities for NAT)**:
 *   Permite que cada navegador descubra su dirección IP pública y puerto detrás del router
 *   para intentar establecer una conexión directa P2P.
 *
 * - **TURN (Traversal Using Relays around NAT)**:
 *   Actúa como servidor puente (relé) cuando la conexión directa P2P está bloqueada por
 *   firewalls corporativos o NATs simétricos.
 *
 * Cómo probar con servidores TURN temporales gratuitos (sin guardar credenciales en Git):
 * 1. Abre https://rstream.io/tools/turn-server
 * 2. Genera unas credenciales TURN temporales.
 * 3. Pega el objeto `{ urls, username, credential }` dentro de `TURN_SERVERS` en tu copia local.
 * 4. Recuerda NO hacer commit de tus credenciales reales.
 */

/** Servidores STUN públicos utilizados para descubrir la IP pública de cada participante. */
export const STUN_SERVERS: readonly RTCIceServer[] = [
  {
    urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
  },
]

/**
 * Servidores TURN opcionales (vacío por defecto para no registrar credenciales en el repositorio).
 *
 * Ejemplo con credenciales temporales obtenidas en https://rstream.io/tools/turn-server:
 * ```ts
 * export const TURN_SERVERS: readonly RTCIceServer[] = [
 *   {
 *     urls: ['turn:host-de-rstream:3478', 'turns:host-de-rstream:443'],
 *     username: 'tu-usuario-temporal',
 *     credential: 'tu-password-temporal',
 *   },
 * ]
 * ```
 */
export const TURN_SERVERS: readonly RTCIceServer[] = []

/**
 * Configuración final que recibe `new RTCPeerConnection(RTC_CONFIG)`.
 * Combina automáticamente los servidores STUN públicos y los TURN que añadas en local.
 */
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [...STUN_SERVERS, ...TURN_SERVERS],
}
