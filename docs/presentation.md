---
marp: true
theme: webrtc-talk
paginate: true
size: 16:9
lang: es
---

<!-- _class: lead -->
<!-- _paginate: false -->

# Más allá de HTTP

Tiempo real en la web con **WebSockets** y **WebRTC**

<div class="meta-pill">Mateo Manchola · FP Superior DAM · Especialización en IA y Big Data</div>

<!--
[00:00 - 01:00]
- Saludo rápido y romper el hielo.
- "Acabáis de terminar de ver APIs, peticiones HTTP y desarrollo en servidor. Hoy vamos a ver justo dónde se queda corto HTTP y qué usamos en el mundo real cuando necesitamos tiempo real de verdad."
- En 1 hora vamos a ir rápido: ~25 minutos de conceptos clave + ~30 minutos de demo y código paso a paso por ramas + 5 min para preguntas.
-->

---

## ¿Quién soy?

<div class="grid-2">
  <div class="card card-blue">
    <span class="badge badge-blue">Formación</span>
    <h3>Mateo Manchola</h3>
    <ul>
      <li>Graduado en <strong>FP Superior DAM</strong></li>
      <li>Cursando <strong>Especialización en IA y Big Data</strong></li>
    </ul>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">Objetivo de hoy (1 hora)</span>
    <h3>De HTTP a tiempo real P2P</h3>
    <ul>
      <li><strong>25 min:</strong> Límites de HTTP, WebSockets y WebRTC</li>
      <li><strong>30 min:</strong> Demo y código real paso a paso</li>
      <li><strong>5 min:</strong> Preguntas y dudas</li>
    </ul>
  </div>
</div>

<!--
[01:00 - 02:30]
- Cercanía: "Hace nada yo estaba haciendo exactamente lo mismo que vosotros ahora en DAM/DAW."
- No hace falta saber WebSockets ni WebRTC de antes: partimos directamente de lo que ya sabéis de HTTP y APIs.
- Al final tendréis el repositorio dividido en ramas por hitos para poder repetirlo en casa sin preocuparos por estilos ni por montar salas.
-->

---

## HTTP: lo hemos usado hasta el cansancio...

<p class="subtitle">Petición → Respuesta → Fin. Simple, fiable… pero limitado.</p>

<div class="diagram">
  <svg viewBox="0 0 920 230" width="880" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="45" width="210" height="130" rx="16" fill="#1e293b" stroke="#3b82f6" stroke-width="2.5"/>
    <text x="125" y="102" fill="#f8fafc" font-size="22" font-weight="700" text-anchor="middle">Cliente</text>
    <text x="125" y="134" fill="#94a3b8" font-size="16" text-anchor="middle">Navegador / App</text>
    <rect x="690" y="45" width="210" height="130" rx="16" fill="#1e293b" stroke="#34d399" stroke-width="2.5"/>
    <text x="795" y="102" fill="#f8fafc" font-size="22" font-weight="700" text-anchor="middle">Servidor</text>
    <text x="795" y="134" fill="#94a3b8" font-size="16" text-anchor="middle">API REST / HTTP</text>
    <line x1="245" y1="88" x2="670" y2="88" stroke="#3b82f6" stroke-width="3.5"/>
    <polygon points="675,88 658,79 658,97" fill="#3b82f6"/>
    <text x="460" y="72" fill="#93c5fd" font-size="18" font-weight="600" text-anchor="middle">1. GET / POST (el cliente SIEMPRE empieza)</text>
    <line x1="675" y1="142" x2="250" y2="142" stroke="#34d399" stroke-width="3.5"/>
    <polygon points="245,142 262,133 262,151" fill="#34d399"/>
    <text x="460" y="172" fill="#6ee7b7" font-size="18" font-weight="600" text-anchor="middle">2. 200 OK + JSON (y se corta la conversación)</text>
  </svg>
</div>

<div class="callout callout-amber">
  <strong>El problema clave:</strong> en HTTP clásico, <strong>el servidor nunca puede hablar primero</strong> si el cliente no le pregunta antes.
</div>

<!--
[02:30 - 04:00]
- Conectar con lo que acaban de ver en clase: endpoints GET, POST, PUT, DELETE, status codes, JSON.
- Remarcar la regla de oro de HTTP: el cliente SIEMPRE inicia la comunicación. El servidor es reactivo, nunca proactivo.
- Pregunta de transición: "Ahora vamos a ver 3 casos súper normales del día a día donde esto empieza a chirriar."
-->

---

## Turno de clase: ¿cómo haríais esto?

<p class="subtitle">Pensad con lo que sabéis hoy de APIs y HTTP...</p>

<div class="grid-3">
  <div class="card card-blue">
    <span class="badge badge-blue">Caso 1</span>
    <h3>💬 Un chat en vivo</h3>
    <p>Envías un mensaje y le aparece al instante a la otra persona sin recargar la página.</p>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">Caso 2</span>
    <h3>🟢 Estado "en línea"</h3>
    <p>Saber en tiempo real si un usuario o un servicio sigue conectado o se acaba de caer.</p>
  </div>
  <div class="card card-purple">
    <span class="badge badge-purple">Caso 3</span>
    <h3>📹 Audio y vídeo</h3>
    <p>Una videollamada 1 a 1 con cámara, micrófono y sin 5 segundos de retraso.</p>
  </div>
</div>

<p class="big-question center">¿Cómo lo resolveríais usando solo HTTP?</p>

<!--
[04:00 - 06:30]
- ¡PARAR AQUÍ Y DEJAR HABLAR A LA CLASE! (2 minutos)
- No adelantar todavía WebSockets ni WebRTC.
- Si nadie se anima, tirar de hilo: "Para el chat, si el servidor no puede avisarme… ¿cómo sé que alguien me escribió?" -> Normalmente alguien dirá "hacer peticiones cada segundo" o "un bucle con fetch".
- Validar sus ideas: "¡Exacto! Eso tiene nombre y se ha usado durante años: Polling."
-->

---

## El "apaño" con HTTP: Polling

<p class="subtitle">Preguntar al servidor cada X segundos si ha pasado algo nuevo.</p>

<div class="grid-2">
  <div>
<pre><code class="language-ts">// "Niño en el coche: ¿hemos llegado ya?"
setInterval(async () =&gt; {
  const res = await fetch('/api/messages')
  const msgs = await res.json()
  render(msgs)
}, 1000)</code></pre>
    <div class="callout callout-amber">
      <strong>95% de peticiones vacías</strong>: consumes red, batería y CPU del servidor preguntando cuando nadie ha escrito nada.
    </div>
  </div>
  <div class="card card-red">
    <span class="badge badge-red">Por qué se queda corto</span>
    <h3>3 límites claros</h3>
    <ul>
      <li><strong>Latencia vs carga:</strong> cada 5s es lento; cada 100ms tumba el servidor.</li>
      <li><strong>Presencia falsa:</strong> no sabes si alguien cerró la pestaña hasta que expira un timeout.</li>
      <li><strong>Vídeo imposible:</strong> 30 fotogramas/segundo + audio en peticiones HTTP no escala.</li>
    </ul>
  </div>
</div>

<!--
[06:30 - 09:00]
- Broma clásica del viaje en coche: "¿Hemos llegado ya? No. ¿Y ahora? No. ¿Y ahora? Sí." Eso es el Short Polling.
- Mencionar de pasada que existió Long Polling (dejar la petición colgada hasta que haya datos), que mejora algo, pero sigue siendo un parche sobre HTTP.
- Transición: "Así que en lugar de forzar a HTTP a hacer algo para lo que no nació, usamos las herramientas hechas para tiempo real."
-->

---

## Las respuestas: cada problema tiene su tecnología

<p class="subtitle">Los mismos 3 casos, resueltos como se hace hoy en producción.</p>

<div class="grid-3">
  <div class="card card-blue">
    <span class="badge badge-blue">Caso 1 · Chat</span>
    <h3>WebSockets</h3>
    <p>Canal abierto cliente ↔ servidor. En cuanto alguien escribe, el servidor empuja el mensaje al instante.</p>
    <p class="small muted">(Y si es P2P directo: <strong>WebRTC DataChannel</strong>)</p>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">Caso 2 · En línea</span>
    <h3>WebSockets</h3>
    <p>Conexión persistente: el servidor recibe eventos reales de <code>connect</code> y <code>disconnect</code> al segundo.</p>
  </div>
  <div class="card card-purple">
    <span class="badge badge-purple">Caso 3 · Audio / Vídeo</span>
    <h3>WebRTC</h3>
    <p>Streaming multimedia <strong>directo entre navegadores (P2P)</strong> optimizado para mínima latencia.</p>
  </div>
</div>

<!--
[09:00 - 11:30]
- Volver sobre los 3 casos que debatimos hace 3 minutos para cerrar el bucle mental.
- Dejar claro que NO se trata de "HTTP es malo": seguimos usando HTTP para login, CRUD, listados, etc.
- WebSockets y WebRTC son el complemento cuando hace falta comunicación viva en tiempo real.
-->

---

## HTTP vs WebSockets vs WebRTC

<div class="grid-3">
  <div class="card card-amber">
    <span class="badge badge-amber">HTTP</span>
    <h3>Cliente → Servidor</h3>
    <div class="diagram">
      <svg viewBox="0 0 260 80" width="240" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="18" width="66" height="44" rx="10" fill="#0f172a" stroke="#fbbf24" stroke-width="2"/>
        <text x="39" y="45" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">CLI</text>
        <rect x="188" y="18" width="66" height="44" rx="10" fill="#0f172a" stroke="#fbbf24" stroke-width="2"/>
        <text x="221" y="45" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">SRV</text>
        <line x1="80" y1="32" x2="176" y2="32" stroke="#fbbf24" stroke-width="2.5"/>
        <polygon points="181,32 171,27 171,37" fill="#fbbf24"/>
        <line x1="181" y1="50" x2="85" y2="50" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5,4"/>
        <polygon points="80,50 90,45 90,55" fill="#94a3b8"/>
      </svg>
    </div>
    <ul>
      <li>Basado en <strong>peticiones</strong></li>
      <li>El cliente siempre inicia</li>
      <li>Ideal para APIs REST / CRUD</li>
    </ul>
  </div>
  <div class="card card-blue">
    <span class="badge badge-blue">WebSockets</span>
    <h3>Cliente ↔ Servidor</h3>
    <div class="diagram">
      <svg viewBox="0 0 260 80" width="240" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="18" width="66" height="44" rx="10" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
        <text x="39" y="45" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">CLI</text>
        <rect x="188" y="18" width="66" height="44" rx="10" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
        <text x="221" y="45" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">SRV</text>
        <line x1="82" y1="40" x2="178" y2="40" stroke="#3b82f6" stroke-width="3.5"/>
        <polygon points="182,40 172,34 172,46" fill="#3b82f6"/>
        <polygon points="78,40 88,34 88,46" fill="#3b82f6"/>
      </svg>
    </div>
    <ul>
      <li>Conexión <strong>persistente</strong></li>
      <li><strong>Bidireccional</strong> (full-duplex)</li>
      <li>Salas, chat, notificaciones, presencia</li>
    </ul>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">WebRTC</span>
    <h3>Peer ↔ Peer (P2P)</h3>
    <div class="diagram">
      <svg viewBox="0 0 260 80" width="240" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="18" width="66" height="44" rx="10" fill="#0f172a" stroke="#34d399" stroke-width="2"/>
        <text x="39" y="45" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">PEER A</text>
        <rect x="188" y="18" width="66" height="44" rx="10" fill="#0f172a" stroke="#34d399" stroke-width="2"/>
        <text x="221" y="45" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">PEER B</text>
        <line x1="82" y1="30" x2="178" y2="30" stroke="#34d399" stroke-width="3"/>
        <line x1="82" y1="42" x2="178" y2="42" stroke="#a78bfa" stroke-width="3"/>
        <line x1="82" y1="54" x2="178" y2="54" stroke="#60a5fa" stroke-width="3"/>
      </svg>
    </div>
    <ul>
      <li><strong>Peer to Peer</strong> y <strong>bidireccional</strong></li>
      <li><strong>Multicanal</strong> y <strong>multimedia</strong></li>
      <li>Vídeo, audio y datos directos</li>
    </ul>
  </div>
</div>

<!--
[11:30 - 14:30]
- Esta es LA diapositiva resumen del bloque 1. Remarcar las 3 palabras clave de cada columna:
  - HTTP: cliente-servidor, peticiones.
  - WebSockets: cliente-servidor, bidireccional.
  - WebRTC: peer-to-peer, multicanal, multimedia y bidireccional.
- Destacar el detalle visual de las 3 líneas en WebRTC: por una misma conexión pueden ir audio, vídeo y canales de datos en paralelo.
-->

---

## WebSockets en 2 minutos (y Socket.IO)

<p class="subtitle">Empieza como una petición HTTP y "asciende" a una conexión viva.</p>

<div class="grid-2">
  <div class="card card-blue">
    <span class="badge badge-blue">Cómo funciona</span>
    <h3>Handshake + Tubo abierto</h3>
    <ul>
      <li>1. El cliente manda HTTP con <code>Upgrade: websocket</code>.</li>
      <li>2. El servidor responde <code>101 Switching Protocols</code>.</li>
      <li>3. A partir de ahí, ambos emiten <strong>eventos</strong> en cualquier momento.</li>
    </ul>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">En nuestra demo (Socket.IO)</span>
    <h3>¿Para qué lo usamos hoy?</h3>
    <ul>
      <li>Crear y unirse a salas (<code>create-room</code>, <code>join-room</code>)</li>
      <li>Saber si alguien entra o sale (<code>peer-joined</code>, <code>peer-left</code>)</li>
      <li><strong>Señalización:</strong> presentar a los dos navegadores para que arranquen WebRTC</li>
    </ul>
  </div>
</div>

<!--
[14:30 - 16:30]
- Explicar por qué usamos Socket.IO encima de WebSockets: salas integradas (`socket.join(roomCode)`), reconexión automática, eventos con nombre y acknowledgements (`emitWithAck`).
- Conectar con WebRTC: "Fijaos en el tercer punto: WebSockets y WebRTC no compiten, trabajan juntos. Usamos WebSockets para presentar a los dos navegadores."
-->

---

## WebRTC por dentro: Tracks y DataChannels

<p class="subtitle">Una sola conexión <code>RTCPeerConnection</code> (siempre cifrada) con dos tipos de tráfico.</p>

<div class="grid-2">
  <div class="card card-purple">
    <span class="badge badge-purple">Media Tracks</span>
    <h3>🎥 Streaming de audio y vídeo</h3>
    <ul>
      <li>Pistas de cámara, micrófono o pantalla (<code>getUserMedia</code>).</li>
      <li>Se envían con <code>pc.addTrack()</code> y se reciben en <code>pc.ontrack</code>.</li>
      <li>Priorizan <strong>baja latencia</strong> (si se pierde un frame, sigue adelante).</li>
    </ul>
  </div>
  <div class="card card-blue">
    <span class="badge badge-blue">DataChannels</span>
    <h3>📦 "WebSockets pero P2P"</h3>
    <ul>
      <li>Canal de texto, JSON o binarios directo entre navegadores.</li>
      <li>Se abre con <code>createDataChannel()</code> y se recibe en <code>ondatachannel</code>.</li>
      <li>API igual que WebSocket: <code>onopen</code>, <code>send()</code>, <code>onmessage</code>.</li>
    </ul>
  </div>
</div>

<!--
[16:30 - 18:30]
- Esta analogía funciona genial: "Media Tracks = streaming en directo; DataChannels = WebSockets pero P2P".
- Comentar brevemente que TODO en WebRTC va cifrado de serie (DTLS/SRTP), no existe WebRTC "sin cifrar".
- En nuestra demo: usaremos Tracks para la videollamada (Hito 2) y un DataChannel para el chat P2P (Hito 3).
-->

---

## ¿De qué depende WebRTC para conectar?

<p class="subtitle">Dos problemas que hay que resolver antes de ver el primer fotograma.</p>

<div class="grid-2">
  <div class="card card-blue">
    <span class="badge badge-blue">1 · SDP (Qué podemos hablar)</span>
    <h3>Session Description Protocol</h3>
    <p>Es la <strong>"carta de presentación"</strong> en texto plano que intercambia cada navegador:</p>
    <ul>
      <li>Qué tiene para enviar (vídeo, audio, DataChannel)</li>
      <li>Qué códecs soporta (VP8, H.264, Opus...)</li>
      <li>Se negocia en un par <strong>Offer → Answer</strong></li>
    </ul>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">2 · ICE (Cómo llegar hasta ti)</span>
    <h3>Interactive Connectivity Establishment</h3>
    <p>Tu PC tiene una IP privada (<code>192.168.x.x</code>) detrás de un router/NAT y firewalls.</p>
    <ul>
      <li>Descubre <strong>rutas posibles</strong> (candidatos ICE)</li>
      <li>Se apoya en servidores <strong>STUN</strong> y <strong>TURN</strong></li>
      <li>Elige automáticamente la ruta más rápida</li>
    </ul>
  </div>
</div>

<!--
[18:30 - 20:30]
- No ahogarse en siglas: resumirlo en dos preguntas humanas:
  1. SDP = "¿Qué idioma hablamos?" (códecs, audio, vídeo, datos).
  2. ICE = "¿A qué dirección tengo que llamar para encontrarte detrás de tu router?"
- Si alguien pregunta por NAT: "En clase todos tenemos una IP local tipo 192.168.1.X; desde fuera de casa nadie puede llamarte a esa IP directamente."
-->

---

## ICE en 1 minuto: STUN vs TURN

<div class="grid-2">
  <div class="card card-green">
    <span class="badge badge-green">Plan A · Directo P2P</span>
    <h3>STUN ("¿Cuál es mi IP pública?")</h3>
    <div class="diagram">
      <svg viewBox="0 0 380 140" width="360" xmlns="http://www.w3.org/2000/svg">
        <rect x="135" y="6" width="110" height="36" rx="8" fill="#0f172a" stroke="#94a3b8" stroke-width="1.8"/>
        <text x="190" y="29" fill="#cbd5e1" font-size="14" font-weight="700" text-anchor="middle">STUN</text>
        <rect x="10" y="88" width="90" height="42" rx="10" fill="#0f172a" stroke="#34d399" stroke-width="2"/>
        <text x="55" y="114" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">Peer A</text>
        <rect x="280" y="88" width="90" height="42" rx="10" fill="#0f172a" stroke="#34d399" stroke-width="2"/>
        <text x="325" y="114" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">Peer B</text>
        <line x1="75" y1="86" x2="145" y2="44" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="4,4"/>
        <line x1="305" y1="86" x2="235" y2="44" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="4,4"/>
        <line x1="108" y1="109" x2="272" y2="109" stroke="#34d399" stroke-width="3.5"/>
        <polygon points="276,109 266,103 266,115" fill="#34d399"/>
        <polygon points="104,109 114,103 114,115" fill="#34d399"/>
        <text x="190" y="132" fill="#6ee7b7" font-size="13" font-weight="600" text-anchor="middle">Tráfico directo P2P</text>
      </svg>
    </div>
    <p>Solo dice tu IP/puerto público. Ligero y gratuito (p. ej. Google STUN).</p>
  </div>
  <div class="card card-amber">
    <span class="badge badge-amber">Plan B · Relé (Firewall estricto)</span>
    <h3>TURN (Servidor puente)</h3>
    <div class="diagram">
      <svg viewBox="0 0 380 140" width="360" xmlns="http://www.w3.org/2000/svg">
        <rect x="135" y="6" width="110" height="38" rx="8" fill="#0f172a" stroke="#fbbf24" stroke-width="2.2"/>
        <text x="190" y="30" fill="#fde68a" font-size="14" font-weight="700" text-anchor="middle">TURN (Relé)</text>
        <rect x="10" y="88" width="90" height="42" rx="10" fill="#0f172a" stroke="#fbbf24" stroke-width="2"/>
        <text x="55" y="114" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">Peer A</text>
        <rect x="280" y="88" width="90" height="42" rx="10" fill="#0f172a" stroke="#fbbf24" stroke-width="2"/>
        <text x="325" y="114" fill="#f8fafc" font-size="14" font-weight="700" text-anchor="middle">Peer B</text>
        <line x1="70" y1="86" x2="145" y2="46" stroke="#fbbf24" stroke-width="3.2"/>
        <line x1="310" y1="86" x2="235" y2="46" stroke="#fbbf24" stroke-width="3.2"/>
        <line x1="115" y1="109" x2="265" y2="109" stroke="#f87171" stroke-width="2" stroke-dasharray="5,5"/>
        <text x="190" y="102" fill="#f87171" font-size="13" font-weight="700" text-anchor="middle">✕ Bloqueado</text>
      </svg>
    </div>
    <p>Reenvía todo el tráfico si el P2P falla. Requiere credenciales (hoy usamos temporales de <code>rstream.io</code>).</p>
  </div>
</div>

<!--
[20:30 - 22:30]
- Regla fácil de recordar:
  - STUN = espejo ("te digo tu IP y os apañáis solos"). Barato, suele funcionar el ~80% de las veces.
  - TURN = puente ("si el WiFi del instituto o una red corporativa bloquea el P2P, paso yo los paquetes por en medio").
- Explicar que TURN consume ancho de banda y por eso pide usuario/contraseña (y que nunca se suben credenciales a Git).
-->

---

## El flujo completo paso a paso

<div class="diagram">
  <svg viewBox="0 0 980 430" width="940" xmlns="http://www.w3.org/2000/svg">
    <rect x="30" y="8" width="210" height="48" rx="12" fill="#1e293b" stroke="#3b82f6" stroke-width="2.5"/>
    <text x="135" y="38" fill="#f8fafc" font-size="18" font-weight="700" text-anchor="middle">Peer A (Creador)</text>
    <rect x="385" y="8" width="210" height="48" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="2.5"/>
    <text x="490" y="38" fill="#fde68a" font-size="18" font-weight="700" text-anchor="middle">Socket.IO (Señalización)</text>
    <rect x="740" y="8" width="210" height="48" rx="12" fill="#1e293b" stroke="#34d399" stroke-width="2.5"/>
    <text x="845" y="38" fill="#f8fafc" font-size="18" font-weight="700" text-anchor="middle">Peer B (Invitado)</text>
    <line x1="135" y1="56" x2="135" y2="415" stroke="#334155" stroke-width="2" stroke-dasharray="6,5"/>
    <line x1="490" y1="56" x2="490" y2="330" stroke="#334155" stroke-width="2" stroke-dasharray="6,5"/>
    <line x1="845" y1="56" x2="845" y2="415" stroke="#334155" stroke-width="2" stroke-dasharray="6,5"/>
    <line x1="145" y1="92" x2="475" y2="92" stroke="#94a3b8" stroke-width="2.5"/>
    <polygon points="482,92 470,86 470,98" fill="#94a3b8"/>
    <text x="312" y="83" fill="#cbd5e1" font-size="15" text-anchor="middle">1a. create-room</text>
    <line x1="835" y1="115" x2="505" y2="115" stroke="#94a3b8" stroke-width="2.5"/>
    <polygon points="498,115 510,109 510,121" fill="#94a3b8"/>
    <text x="668" y="106" fill="#cbd5e1" font-size="15" text-anchor="middle">1b. join-room (código)</text>
    <line x1="480" y1="144" x2="150" y2="144" stroke="#fbbf24" stroke-width="2.5"/>
    <polygon points="143,144 155,138 155,150" fill="#fbbf24"/>
    <text x="312" y="135" fill="#fde68a" font-size="15" font-weight="600" text-anchor="middle">2. peer-joined</text>
    <line x1="145" y1="194" x2="830" y2="194" stroke="#3b82f6" stroke-width="3"/>
    <polygon points="837,194 825,188 825,200" fill="#3b82f6"/>
    <rect x="330" y="172" width="320" height="26" rx="6" fill="#0f172a"/>
    <text x="490" y="190" fill="#93c5fd" font-size="15" font-weight="700" text-anchor="middle">3. Offer (SDP + DataChannel)</text>
    <line x1="835" y1="246" x2="150" y2="246" stroke="#34d399" stroke-width="3"/>
    <polygon points="143,246 155,240 155,252" fill="#34d399"/>
    <rect x="370" y="224" width="240" height="26" rx="6" fill="#0f172a"/>
    <text x="490" y="242" fill="#6ee7b7" font-size="15" font-weight="700" text-anchor="middle">4. Answer (SDP)</text>
    <line x1="150" y1="298" x2="830" y2="298" stroke="#a78bfa" stroke-width="2.5" stroke-dasharray="7,4"/>
    <polygon points="837,298 825,292 825,304" fill="#a78bfa"/>
    <polygon points="143,298 155,292 155,304" fill="#a78bfa"/>
    <rect x="330" y="276" width="320" height="26" rx="6" fill="#0f172a"/>
    <text x="490" y="294" fill="#c4b5fd" font-size="15" font-weight="700" text-anchor="middle">5. ICE candidates ↔ (en paralelo)</text>
    <rect x="135" y="346" width="710" height="58" rx="14" fill="rgba(52, 211, 153, 0.16)" stroke="#34d399" stroke-width="3"/>
    <text x="490" y="381" fill="#6ee7b7" font-size="20" font-weight="700" text-anchor="middle">6. Conexión P2P directa: 🎥 Vídeo + 🎤 Audio + 💬 Chat (sin servidor)</text>
  </svg>
</div>

<!--
[22:30 - 25:00]
- Recorrer las 6 flechas con calma señalando la pantalla:
  1. Entran a la sala por Socket.IO (`create-room` / `join-room`).
  2. El servidor avisa al creador (`peer-joined`).
  3. El creador manda su `Offer` (qué tiene + canal de chat).
  4. El invitado responde con `Answer`.
  5. En paralelo intercambian candidatos ICE (las rutas descubiertas con STUN/TURN).
  6. A partir del paso 6, el servidor de en medio DESAPARECE de la conversación: vídeo, audio y chat van directos Peer A ↔ Peer B.
- Transición: "Ahora vamos a ver esto mismo funcionando en código real."
-->

---

<!-- _class: lead -->

# ¡Al código!

Demo paso a paso por ramas

<div class="code-layout">
  <div class="grid-4">
    <div class="card card-amber">
      <span class="branch-tag">0-base-project</span>
      <p>UI, salas, Socket.IO y cámara local listos. <code>WebrtcService</code> vacío para centrarse solo en WebRTC.</p>
    </div>
    <div class="card card-blue">
      <span class="branch-tag">1-rtc-config</span>
      <p>Servidores STUN/TURN, <code>RTCPeerConnection</code> y flujo placeholder de eventos en consola.</p>
    </div>
    <div class="card card-green">
      <span class="branch-tag">2-call-connection</span>
      <p>Offer/Answer/ICE reales + <code>addTrack</code> y <code>ontrack</code> → <strong>videollamada 1 a 1</strong>.</p>
    </div>
    <div class="card card-purple">
      <span class="branch-tag">3-datachannel-chat</span>
      <p><code>RTCDataChannel</code> conectado al chat → <strong>mensajería P2P directa</strong>.</p>
    </div>
  </div>
  <div class="card card-blue qr-card">
    <span class="badge badge-blue">Repo en directo</span>
    <div class="qr-box">
      <svg xmlns="http://www.w3.org/2000/svg" width="185" height="185" viewBox="0 0 41 41" shape-rendering="crispEdges"><path fill="#ffffff" d="M0 0h41v41H0z"/><path stroke="#000000" d="M4 4.5h7m3 0h2m4 0h1m2 0h3m1 0h1m2 0h7M4 5.5h1m5 0h1m8 0h2m1 0h1m1 0h3m3 0h1m5 0h1M4 6.5h1m1 0h3m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m6 0h2m3 0h1m1 0h3m1 0h1M4 7.5h1m1 0h3m1 0h1m1 0h1m3 0h1m2 0h1m2 0h1m3 0h1m1 0h1m1 0h1m1 0h3m1 0h1M4 8.5h1m1 0h3m1 0h1m1 0h1m2 0h1m1 0h4m3 0h2m1 0h1m2 0h1m1 0h3m1 0h1M4 9.5h1m5 0h1m1 0h2m2 0h1m6 0h1m4 0h1m1 0h1m5 0h1M4 10.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M12 11.5h2m1 0h2m3 0h1m1 0h4M4 12.5h1m1 0h5m2 0h6m2 0h1m1 0h1m6 0h5M8 13.5h1m3 0h2m1 0h3m2 0h5m2 0h1m2 0h2m1 0h4M5 14.5h1m3 0h5m3 0h3m1 0h1m2 0h3m1 0h1m3 0h1m1 0h1M5 15.5h2m1 0h1m2 0h1m1 0h1m1 0h3m2 0h3m1 0h3m1 0h1m1 0h1m1 0h4M5 16.5h1m1 0h2m1 0h2m1 0h3m2 0h1m1 0h1m2 0h2m1 0h4m1 0h3M5 17.5h3m1 0h1m2 0h1m2 0h3m1 0h1m2 0h1m4 0h1m1 0h2m3 0h3M5 18.5h2m3 0h2m1 0h1m3 0h4m3 0h1m1 0h1m2 0h2m2 0h3M4 19.5h1m4 0h1m2 0h2m1 0h1m2 0h2m5 0h1m3 0h2m3 0h1M4 20.5h1m1 0h1m1 0h5m1 0h1m3 0h2m1 0h1m4 0h4m1 0h3m2 0h1M4 21.5h1m1 0h1m2 0h1m1 0h3m1 0h1m1 0h1m2 0h1m1 0h1m1 0h1m2 0h1m2 0h2m1 0h2m1 0h1M5 22.5h1m1 0h4m4 0h2m1 0h3m1 0h1m1 0h1m1 0h1m1 0h1m2 0h2m1 0h2M4 23.5h1m1 0h3m2 0h1m1 0h3m3 0h1m3 0h4m3 0h5M5 24.5h1m1 0h9m1 0h1m1 0h1m2 0h2m1 0h1m2 0h2m1 0h3m1 0h2M4 25.5h1m1 0h1m1 0h1m2 0h1m1 0h4m2 0h3m2 0h2m1 0h4m3 0h1m1 0h1M4 26.5h1m4 0h5m1 0h1m2 0h1m2 0h1m1 0h1m5 0h1m2 0h1m2 0h1M4 27.5h1m1 0h3m11 0h1m2 0h8m3 0h3M4 28.5h1m5 0h4m3 0h2m2 0h3m2 0h1m1 0h5m2 0h2M12 29.5h1m5 0h1m1 0h4m3 0h2m3 0h1m1 0h1m1 0h1M4 30.5h7m2 0h1m3 0h1m1 0h3m2 0h1m1 0h3m1 0h1m1 0h1m1 0h2M4 31.5h1m5 0h1m1 0h2m1 0h3m1 0h4m1 0h1m2 0h2m3 0h5M4 32.5h1m1 0h3m1 0h1m1 0h1m3 0h3m1 0h1m2 0h4m1 0h6m1 0h2M4 33.5h1m1 0h3m1 0h1m1 0h1m4 0h1m1 0h1m1 0h2m4 0h3m2 0h2m2 0h1M4 34.5h1m1 0h3m1 0h1m1 0h1m2 0h2m2 0h2m3 0h1m1 0h1m3 0h2m1 0h1M4 35.5h1m5 0h1m3 0h6m5 0h2m2 0h1m2 0h3M4 36.5h7m1 0h2m1 0h1m2 0h2m6 0h3m2 0h1m1 0h1m1 0h1"/></svg>
    </div>
    <p>Escanea para bajar el repo e ir ojeándolo</p>
    <a href="https://github.com/Mateo-Manchola12/webrtc-demo">github.com/Mateo-Manchola12/webrtc-demo</a>
  </div>
</div>

<!--
[25:00 - 27:00]
- Invitar a escanear el QR ahora para que vayan clonando y ojeando el repo mientras recorremos el código.
- Explicar la estructura de ramas del repo:
  - Si queréis practicar en casa sin pelearos con CSS ni Socket.IO, hacéis `git checkout 0-base-project`.
  - Si os atascáis en algún paso, podéis saltar a la rama siguiente o mirar `main` con todo resuelto.
- Cambiar al IDE y al navegador (`npm run demo` en http://localhost:4000 con dos pestañas).
-->

---

## Chuleta de código: las 4 piezas de WebRTC

<div class="grid-4">
  <div class="card card-amber">
    <span class="badge badge-amber">1 · Conexión (STUN / TURN)</span>
    <pre><code class="language-ts">const pc = new RTCPeerConnection(
  RTC_CONFIG,
)</code></pre>
  </div>
  <div class="card card-purple">
    <span class="badge badge-purple">2 · Vídeo y Audio (Tracks)</span>
    <pre><code class="language-ts">pc.addTrack(track, localStream)
pc.ontrack = (e) =&gt;
  remoteStream.set(e.streams[0])</code></pre>
  </div>
  <div class="card card-blue">
    <span class="badge badge-blue">3 · Negociación (SDP + ICE)</span>
    <pre><code class="language-ts">const offer = await pc.createOffer()
await pc.setLocalDescription(offer)
pc.onicecandidate = (e) =&gt;
  sendIceCandidate(e.candidate)</code></pre>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">4 · Chat P2P (DataChannel)</span>
    <pre><code class="language-ts">const ch = pc.createDataChannel('chat')
ch.onmessage = (e) =&gt;
  addRemoteMessage(e.data)</code></pre>
  </div>
</div>

<div class="callout callout-green">
  <strong>Idea clave:</strong> toda la "magia" de la videollamada y el chat P2P sale de estas 4 APIs nativas del navegador (cero librerías externas de WebRTC).
</div>

<!--
[27:00 - 55:00] — BLOQUE DE DEMO / LIVE CODING (30 min)
Guía rápida de tiempos para el bloque práctico:
- [27:00 - 32:00] `0-base-project`: enseñar estructura (`signaling.ts`, `socket.service.ts`, `call.page.ts`) y crear una sala en 2 pestañas.
- [32:00 - 39:00] `1-rtc-config`: enseñar `webrtc.config.ts` (STUN + `rstream.io` TURN), `initPeerConnection()` y probar los logs `1 → 6` en consola.
- [39:00 - 48:00] `2-call-connection`: enseñar `addTrack` / `ontrack`, `createOffer` / `handleOffer` / `pendingIceCandidates` y probar la videollamada real.
- [48:00 - 55:00] `3-datachannel-chat`: enseñar `createDataChannel('chat')` / `ondatachannel` + `MessageService`, probar el chat P2P y enseñar en Network/WS que los mensajes NO pasan por Socket.IO.
-->

---

<!-- _class: lead -->

## Para llevarse a casa

<div class="grid-3" style="text-align: left; margin-top: 16px;">
  <div class="card card-amber">
    <span class="badge badge-amber">HTTP</span>
    <h3>Peticiones puntuales</h3>
    <p>Login, CRUD, formularios y APIs REST clásicas.</p>
  </div>
  <div class="card card-blue">
    <span class="badge badge-blue">WebSockets</span>
    <h3>Tiempo real con servidor</h3>
    <p>Salas, presencia, notificaciones y señalización.</p>
  </div>
  <div class="card card-green">
    <span class="badge badge-green">WebRTC</span>
    <h3>Tiempo real P2P</h3>
    <p>Audio, vídeo y datos directos entre navegadores.</p>
  </div>
</div>

<div class="qr-row">
  <div class="qr-box">
    <svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 41 41" shape-rendering="crispEdges"><path fill="#ffffff" d="M0 0h41v41H0z"/><path stroke="#000000" d="M4 4.5h7m3 0h2m4 0h1m2 0h3m1 0h1m2 0h7M4 5.5h1m5 0h1m8 0h2m1 0h1m1 0h3m3 0h1m5 0h1M4 6.5h1m1 0h3m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m6 0h2m3 0h1m1 0h3m1 0h1M4 7.5h1m1 0h3m1 0h1m1 0h1m3 0h1m2 0h1m2 0h1m3 0h1m1 0h1m1 0h1m1 0h3m1 0h1M4 8.5h1m1 0h3m1 0h1m1 0h1m2 0h1m1 0h4m3 0h2m1 0h1m2 0h1m1 0h3m1 0h1M4 9.5h1m5 0h1m1 0h2m2 0h1m6 0h1m4 0h1m1 0h1m5 0h1M4 10.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M12 11.5h2m1 0h2m3 0h1m1 0h4M4 12.5h1m1 0h5m2 0h6m2 0h1m1 0h1m6 0h5M8 13.5h1m3 0h2m1 0h3m2 0h5m2 0h1m2 0h2m1 0h4M5 14.5h1m3 0h5m3 0h3m1 0h1m2 0h3m1 0h1m3 0h1m1 0h1M5 15.5h2m1 0h1m2 0h1m1 0h1m1 0h3m2 0h3m1 0h3m1 0h1m1 0h1m1 0h4M5 16.5h1m1 0h2m1 0h2m1 0h3m2 0h1m1 0h1m2 0h2m1 0h4m1 0h3M5 17.5h3m1 0h1m2 0h1m2 0h3m1 0h1m2 0h1m4 0h1m1 0h2m3 0h3M5 18.5h2m3 0h2m1 0h1m3 0h4m3 0h1m1 0h1m2 0h2m2 0h3M4 19.5h1m4 0h1m2 0h2m1 0h1m2 0h2m5 0h1m3 0h2m3 0h1M4 20.5h1m1 0h1m1 0h5m1 0h1m3 0h2m1 0h1m4 0h4m1 0h3m2 0h1M4 21.5h1m1 0h1m2 0h1m1 0h3m1 0h1m1 0h1m2 0h1m1 0h1m1 0h1m2 0h1m2 0h2m1 0h2m1 0h1M5 22.5h1m1 0h4m4 0h2m1 0h3m1 0h1m1 0h1m1 0h1m1 0h1m2 0h2m1 0h2M4 23.5h1m1 0h3m2 0h1m1 0h3m3 0h1m3 0h4m3 0h5M5 24.5h1m1 0h9m1 0h1m1 0h1m2 0h2m1 0h1m2 0h2m1 0h3m1 0h2M4 25.5h1m1 0h1m1 0h1m2 0h1m1 0h4m2 0h3m2 0h2m1 0h4m3 0h1m1 0h1M4 26.5h1m4 0h5m1 0h1m2 0h1m2 0h1m1 0h1m5 0h1m2 0h1m2 0h1M4 27.5h1m1 0h3m11 0h1m2 0h8m3 0h3M4 28.5h1m5 0h4m3 0h2m2 0h3m2 0h1m1 0h5m2 0h2M12 29.5h1m5 0h1m1 0h4m3 0h2m3 0h1m1 0h1m1 0h1M4 30.5h7m2 0h1m3 0h1m1 0h3m2 0h1m1 0h3m1 0h1m1 0h1m1 0h2M4 31.5h1m5 0h1m1 0h2m1 0h3m1 0h4m1 0h1m2 0h2m3 0h5M4 32.5h1m1 0h3m1 0h1m1 0h1m3 0h3m1 0h1m2 0h4m1 0h6m1 0h2M4 33.5h1m1 0h3m1 0h1m1 0h1m4 0h1m1 0h1m1 0h2m4 0h3m2 0h2m2 0h1M4 34.5h1m1 0h3m1 0h1m1 0h1m2 0h2m2 0h2m3 0h1m1 0h1m3 0h2m1 0h1M4 35.5h1m5 0h1m3 0h6m5 0h2m2 0h1m2 0h3M4 36.5h7m1 0h2m1 0h1m2 0h2m6 0h3m2 0h1m1 0h1m1 0h1"/></svg>
  </div>
  <div class="qr-info">
    <p class="big-question" style="margin: 0 0 6px;">¿Preguntas? 🙌</p>
    <p style="margin: 0 0 6px;"><a href="https://github.com/Mateo-Manchola12/webrtc-demo">github.com/Mateo-Manchola12/webrtc-demo</a></p>
    <p class="small muted" style="margin: 0;">Empieza desde cero con <code>git checkout 0-base-project</code> · Mateo Manchola</p>
  </div>
</div>

<!--
[55:00 - 60:00]
- Repasar las 3 tarjetas en 30 segundos: cada protocolo tiene su sitio y juntos brillan.
- Abrir turno de preguntas (5 minutos).
- Preguntas frecuentes que pueden salir:
  - "¿Y si hay 10 personas en una videollamada?" -> P2P puro (mesh) no escala bien a partir de 4-6 personas; ahí se usa un servidor intermedio SFU (LiveKit, mediasoup, Janus).
  - "¿Hace falta HTTPS en producción?" -> Sí, `getUserMedia` solo funciona en `https://` o `localhost`.
  - "¿Por qué mi chat P2P no guarda historial?" -> Porque no pasa por servidor ni base de datos; si quisieras historial persistente, lo guardarías por HTTP/WebSocket.
-->
