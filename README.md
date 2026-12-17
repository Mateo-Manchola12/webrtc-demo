# WebRTC Demo

Aplicación de videollamada 1 a 1 con chat en tiempo real construida con **Angular 22**, **Tailwind CSS** y **Socket.IO**, diseñada para practicar **WebRTC** paso a paso sin tener que preocuparte por estilos, gestión de salas ni servidor de señalización.

---

## Ramas del proyecto (Hitos)

El repositorio está organizado en ramas progresivas para que puedas seguir la implementación paso a paso o consultar la solución completa:

| Rama                 | Hito                                      | Qué incluye                                                                                                                                                |
| -------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0-base-project`     | **Hito 0 · Base**                         | UI completa (inicio, videollamada y chat), cámara local, gestión de salas y servidor de señalización Socket.IO listos. `WebrtcService` vacío para empezar. |
| `1-rtc-config`       | **Hito 1 · Configuración y señalización** | Configuración de `RTCPeerConnection` (STUN/TURN) y métodos base para gestionar el flujo `peer-joined` → `offer` → `answer` → `ice-candidate`.              |
| `2-call-connection`  | **Hito 2 · Videollamada P2P**             | Conexión de los tracks de cámara/micrófono local a WebRTC y visualización del stream remoto en la interfaz.                                                |
| `3-datachannel-chat` | **Hito 3 · Chat P2P**                     | Creación de un `RTCDataChannel` para enviar y recibir mensajes directamente entre peers sin pasar por el servidor.                                         |
| `main`               | **Proyecto completo**                     | Implementación final completa lista para probar y usar como referencia.                                                                                    |

Para empezar desde cero con tu propia implementación de WebRTC:

```bash
git checkout 0-base-project
```

---

## Requisitos previos

- **Node.js** 20 o superior
- **npm** 10+
- Navegador moderno con soporte para WebRTC (Chrome, Edge, Firefox o Safari)

---

## Instalación y ejecución

Instala las dependencias:

```bash
npm install
```

### Opción A — Ejecutar la app completa (recomendado para probar rápido)

Compila la aplicación y levanta el servidor Express + SSR + señalización Socket.IO en un único proceso:

```bash
npm run demo
```

Abre `http://localhost:4000` en dos pestañas (o dos navegadores) para crear una sala y unirte con el código generado.

### Opción B — Desarrollo con recarga en caliente (`ng serve`)

`ng serve` no arranca el servidor de señalización Socket.IO, así que en desarrollo se usan dos terminales:

1. **Terminal 1** (servidor de señalización en el puerto `4000`, requiere haber ejecutado `npm run build` al menos una vez):
   ```bash
   npm run build && npm run serve:ssr:webrtc-demo
   ```
2. **Terminal 2** (frontend Angular con recarga en caliente en el puerto `4200`, conectado automáticamente a `localhost:4000`):
   ```bash
   npm start
   ```

Abre `http://localhost:4200`.

> **Nota sobre cámara/micrófono en local:** `localhost` es un contexto seguro y el navegador permite `getUserMedia` sin HTTPS. Si abres dos pestañas en el mismo equipo y el sistema bloquea la cámara en la segunda pestaña, la app seguirá funcionando y mostrará un aviso en el recuadro de vídeo.

---

## Qué incluye el Hito 0 (`0-base-project`)

Todo el entorno alrededor de WebRTC ya está implementado y funcionando:

- **Servidor de señalización en memoria** (`src/signaling.ts` + `src/server.ts`):
  - Crea salas de máximo 2 participantes con código de 6 caracteres.
  - Reenvía automáticamente los eventos de señalización WebRTC (`offer`, `answer`, `ice-candidate`) al otro peer de la sala.
  - Notifica cuando un participante entra (`peer-joined`) o sale (`peer-left`), y limpia la sala cuando queda vacía.
- **Página de inicio** (`src/app/pages/main.page.ts`):
  - Crear una sala nueva o unirse introduciendo un código existente.
  - Indicador de conexión con el servidor de señalización y mensajes de error.
- **Página de llamada** (`src/app/pages/call.page.ts`):
  - Captura y previsualización de cámara/micrófono local (con liberación automática al salir).
  - Contenedor `<video #remoteVideo>` y señal `remoteStream` preparados para conectar el stream remoto.
  - Barra de sala con código copiable, botón de salida y acceso directo por URL (`/:roomCode`).
  - Panel de chat con avisos de entrada/salida de sala y envío local preparado para conectar a `RTCDataChannel`.
- **Servicios base**:
  - `SocketService`: instancia única del cliente Socket.IO en navegador y señal `connected`.
  - `RoomService`: `createRoom()`, `joinRoom(code)`, `leaveRoom()` y señal `room`.
  - `MessageService`: estado reactivo de mensajes (`messages`), `sendMessage()`, `addRemoteMessage()`, `clearMessages()` y avisos de `peer-joined` / `peer-left`.
  - `WebrtcService`: servicio vacío como punto de partida para implementar WebRTC.

## Qué incluye el Hito 1 (`1-rtc-config`)

Prepara toda la base de WebRTC y comprueba el recorrido completo de señalización entre dos navegadores antes de enviar audio o vídeo real:

- **Configuración ICE (STUN y TURN)** (`src/app/config/webrtc.config.ts`):
  - Servidores STUN públicos de Google en `STUN_SERVERS`.
  - Array `TURN_SERVERS` vacío (sin credenciales en Git) listo para pegar credenciales temporales generadas en [rstream.io/tools/turn-server](https://rstream.io/tools/turn-server) en tu copia local.
  - Objeto `RTC_CONFIG` listo para pasar a `new RTCPeerConnection(RTC_CONFIG)`.
- **Ciclo de vida de `RTCPeerConnection`** (`src/app/services/webrtc.service.ts`):
  - `initPeerConnection()` crea la conexión con `RTC_CONFIG` y engancha `onicecandidate`, `onconnectionstatechange` y `oniceconnectionstatechange`.
  - Señales reactivas `connectionState` e `iceConnectionState`.
  - `closeConnection()` desengancha callbacks, cierra la conexión y limpia recursos.
- **Flujo de señalización con métodos placeholder** (`src/app/services/webrtc.service.ts`):
  - Listeners de Socket.IO para `peer-joined`, `offer`, `answer`, `ice-candidate` y `peer-left`.
  - Métodos comentados (`createOffer`, `handleOffer`, `handleAnswer`, `sendIceCandidate`, `handleIceCandidate`) que encadenan eventos de prueba visibles paso a paso en la consola.
- **Inicialización temprana y limpieza**:
  - `provideAppInitializer` en `src/app/app.config.ts` para registrar los listeners antes de cargar la ruta lazy `CallPage` (evitando que el invitado pierda el `offer`).
  - Cierre de la conexión WebRTC en `CallPage.ngOnDestroy()`.

## Qué incluye el Hito 2 (`2-call-connection`)

Sustituye los placeholders por la negociación WebRTC real y conecta cámara y micrófono para lograr la videollamada 1 a 1:

- **Pistas locales y stream remoto** (`src/app/services/webrtc.service.ts`):
  - `setLocalStream(stream)` y `attachLocalTracks(pc)` adjuntan los tracks de cámara y micrófono mediante `pc.addTrack(track, stream)` sin duplicados.
  - `pc.ontrack` recoge los tracks entrantes y los expone en la señal `remoteStream`.
- **Negociación SDP real + ICE** (`src/app/services/webrtc.service.ts`):
  - `createOffer()` genera el Offer SDP real (`offerToReceiveAudio` / `offerToReceiveVideo`) y llama a `setLocalDescription()`.
  - `handleOffer()` aplica `setRemoteDescription()`, genera el Answer SDP real y lo envía de vuelta.
  - `handleAnswer()` completa la negociación SDP en el creador.
  - Cola `pendingIceCandidates` + `flushPendingIceCandidates()` para aplicar de forma segura cualquier candidato ICE que llegue antes de `setRemoteDescription()`.
  - Renegociación automática (`renegotiate()`) si la cámara local se activa después del primer intercambio Offer/Answer.
- **Integración con la UI** (`src/app/pages/call.page.ts`):
  - Envía el stream local a `WebrtcService.setLocalStream()` al obtener permisos y lo limpia al salir.
  - Conecta `remoteStream` directamente a `WebrtcService.remoteStream` para mostrar el vídeo del otro participante en `<video #remoteVideo>`.

## Qué incluye el Hito 3 (`3-datachannel-chat`)

Añade mensajería P2P directa mediante `RTCDataChannel`, enviando los mensajes entre navegadores sin pasar por el servidor de señalización:

- **Canal de datos P2P** (`src/app/services/webrtc.service.ts`):
  - El creador abre `pc.createDataChannel('chat')` antes de `createOffer()` para negociar SCTP en el SDP inicial.
  - El invitado recibe el canal a través de `pc.ondatachannel`.
  - `setupDataChannel()` gestiona `onopen`, `onclose`, `onerror` y `onmessage`, exponiendo la señal `dataChannelOpen`, `sendChatMessage(text)` y `onChatMessage(listener)`.
  - Limpieza del canal de datos en `closeConnection()`.
- **Chat P2P en el servicio de mensajes y la UI** (`src/app/services/message.service.ts` + `src/app/pages/call.page.ts`):
  - `MessageService` envía cada mensaje por `WebrtcService.sendChatMessage()` y escucha los entrantes con `WebrtcService.onChatMessage()`, manteniendo los avisos de sistema (`peer-joined` / `peer-left`) por Socket.IO.
  - `CallPage` muestra en la cabecera si el chat P2P está conectado y habilita el formulario en cuanto el `RTCDataChannel` queda abierto.

---

## Estructura del proyecto

```text
src/
├── server.ts                        # Servidor Express + Angular SSR + Socket.IO
├── signaling.ts                     # Lógica de salas y reenvío de señales WebRTC
├── shared/
│   └── signaling.types.ts           # Contratos TypeScript de eventos Socket.IO
└── app/
    ├── app.config.ts                # Router, hidratación e inicialización de WebrtcService
    ├── app.routes.ts                # Rutas: '' (MainPage) y ':roomCode' (CallPage)
    ├── config/
    │   └── webrtc.config.ts         # Servidores STUN públicos y plantilla TURN (rstream.io)
    ├── pages/
    │   ├── main.page.ts             # Crear / unirse a una sala
    │   └── call.page.ts             # Vídeo local/remoto, controles de sala y chat
    └── services/
        ├── socket.service.ts        # Cliente Socket.IO tipado
        ├── room.service.ts          # Gestión de salas
        ├── message.service.ts       # Historial del chat P2P y avisos de sala
        └── webrtc.service.ts        # Conexión WebRTC, señalización, media y DataChannel P2P
```

---

## Eventos de señalización disponibles

Todos los eventos están tipados en `src/shared/signaling.types.ts` y listos para usarse desde `SocketService`:

### Cliente → Servidor (`socket.emit(...)`)

| Evento          | Payload                   | Uso                                                                 |
| --------------- | ------------------------- | ------------------------------------------------------------------- |
| `create-room`   | _(ack)_                   | Crea una sala nueva (gestionado por `RoomService`).                 |
| `join-room`     | `roomCode` _(ack)_        | Une al usuario a una sala existente (gestionado por `RoomService`). |
| `offer`         | `{ roomCode, sdp }`       | Envía el SDP Offer al otro peer de la sala.                         |
| `answer`        | `{ roomCode, sdp }`       | Envía el SDP Answer al creador de la oferta.                        |
| `ice-candidate` | `{ roomCode, candidate }` | Envía un candidato ICE al otro peer.                                |
| `leave-room`    | —                         | Saca al usuario de la sala actual (gestionado por `RoomService`).   |

### Servidor → Cliente (`socket.on(...)`)

| Evento          | Payload                   | Cuándo se recibe                                                                                              |
| --------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `peer-joined`   | `{ peerId }`              | Lo recibe el creador de la sala cuando entra el segundo participante (momento ideal para iniciar el `Offer`). |
| `peer-left`     | `{ peerId }`              | Lo recibe el peer restante cuando la otra persona sale o se desconecta.                                       |
| `offer`         | `{ roomCode, sdp }`       | Lo recibe el invitado cuando el creador envía su Offer.                                                       |
| `answer`        | `{ roomCode, sdp }`       | Lo recibe el creador cuando el invitado responde con su Answer.                                               |
| `ice-candidate` | `{ roomCode, candidate }` | Lo recibe el otro peer cada vez que se intercambia un candidato ICE.                                          |

---

## Scripts útiles

| Comando          | Descripción                                                                   |
| ---------------- | ----------------------------------------------------------------------------- |
| `npm run demo`   | Compila y arranca la app completa con señalización en `http://localhost:4000` |
| `npm start`      | Servidor de desarrollo Angular (`http://localhost:4200`)                      |
| `npm run build`  | Compila el proyecto en `dist/`                                                |
| `npm run check`  | Ejecuta ESLint, comprobación de tipos TypeScript y Prettier                   |
| `npm run format` | Formatea el código con Prettier                                               |
