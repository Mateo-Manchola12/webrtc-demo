import { DatePipe, isPlatformBrowser } from '@angular/common'
import type { OnDestroy, OnInit } from '@angular/core'
import { Component, effect, type ElementRef, inject, input, PLATFORM_ID, signal, viewChild } from '@angular/core'
import { Router } from '@angular/router'
import { MessageService } from '../services/message.service'
import { RoomService } from '../services/room.service'
import { SocketService } from '../services/socket.service'
import { WebrtcService } from '../services/webrtc.service'

@Component({
  selector: 'app-call',
  imports: [DatePipe],
  template: `
    <div class="grid h-screen grid-cols-[auto_1fr] grid-rows-2 gap-4 bg-gray-50 p-4">
      <!-- Camera 1 - Remote -->
      <div
        class="relative row-start-1 aspect-4/3 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
      >
        <video autoplay playsinline class="h-full w-full object-cover" #remoteVideo></video>
        @if (!remoteStream()) {
          <div class="absolute inset-0 flex items-center justify-center bg-gray-100 p-4 text-center">
            <p class="text-sm text-gray-600">Esperando vídeo remoto...</p>
          </div>
        }
        <span class="absolute bottom-3 left-3 rounded-lg bg-gray-900/75 px-2.5 py-1 text-xs font-medium text-white">
          Invitado
        </span>
      </div>

      <!-- Camera 2 - Local -->
      <div
        class="relative row-start-2 aspect-4/3 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
      >
        <video autoplay muted playsinline class="h-full w-full object-cover" #localVideo></video>
        @if (!localStream()) {
          <div class="absolute inset-0 flex items-center justify-center bg-gray-100 p-4 text-center">
            <p class="text-sm text-gray-600">{{ mediaError() ?? 'Activando cámara...' }}</p>
          </div>
        }
        <span class="absolute bottom-3 left-3 rounded-lg bg-gray-900/75 px-2.5 py-1 text-xs font-medium text-white">
          Tú
        </span>
      </div>

      <!-- Chat -->
      <section
        aria-label="Chat de la sala"
        class="col-start-2 row-span-2 flex min-h-0 flex-col rounded-2xl border border-gray-200 bg-white shadow-sm"
      >
        <header class="border-b border-gray-200 px-6 py-6">
          <h2 class="text-lg font-semibold text-gray-800">Chat</h2>
          <p class="text-sm text-gray-600">
            {{ chatReady() ? 'Chat P2P conectado' : 'Esperando conexión P2P...' }}
          </p>
        </header>

        <div
          #messagesContainer
          role="log"
          aria-live="polite"
          aria-label="Mensajes del chat"
          class="flex-1 space-y-3 overflow-y-auto p-6"
        >
          @for (message of messages(); track message.id) {
            @if (message.sender === 'system') {
              <div class="flex justify-center">
                <span class="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                  {{ message.text }}
                </span>
              </div>
            } @else {
              <div
                class="flex flex-col gap-1"
                [class.items-end]="message.sender === 'local'"
                [class.items-start]="message.sender === 'remote'"
              >
                <div
                  class="max-w-[80%] rounded-2xl px-4 py-2.5 text-sm wrap-break-word"
                  [class.rounded-br-sm]="message.sender === 'local'"
                  [class.bg-blue-600]="message.sender === 'local'"
                  [class.text-white]="message.sender === 'local'"
                  [class.rounded-bl-sm]="message.sender === 'remote'"
                  [class.bg-gray-100]="message.sender === 'remote'"
                  [class.text-gray-800]="message.sender === 'remote'"
                >
                  {{ message.text }}
                </div>
                <span class="px-1 text-xs text-gray-500">
                  {{ message.sender === 'local' ? 'Tú' : 'Invitado' }} · {{ message.time | date: 'shortTime' }}
                </span>
              </div>
            }
          } @empty {
            <div class="flex h-full items-center justify-center">
              <p class="text-center text-sm text-gray-500">
                {{
                  chatReady()
                    ? 'Todavía no hay mensajes. ¡Escribe el primero!'
                    : 'Cuando la otra persona se conecte podrás enviar mensajes P2P.'
                }}
              </p>
            </div>
          }
        </div>

        <form class="flex gap-3 border-t border-gray-200 p-4" (submit)="sendMessage($event)">
          <label for="chat-message" class="sr-only">Escribe un mensaje</label>
          <input
            #messageInput
            id="chat-message"
            type="text"
            autocomplete="off"
            [disabled]="!chatReady()"
            [placeholder]="chatReady() ? 'Escribe un mensaje...' : 'Esperando a la otra persona...'"
            [value]="draft()"
            (input)="draft.set(messageInput.value)"
            class="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-800 placeholder:text-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500"
          />
          <button
            type="submit"
            [disabled]="!chatReady() || !draft().trim()"
            class="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:scale-105 hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
          >
            Enviar
          </button>
        </form>
      </section>
    </div>

    <div
      class="absolute top-10 right-10 flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-5 py-3 shadow-sm"
    >
      <span class="text-sm text-gray-500">Sala:</span>
      <span class="font-mono text-lg font-semibold tracking-widest text-gray-800">{{ roomCode().toUpperCase() }}</span>
      <button
        type="button"
        (click)="copyCode()"
        class="rounded-lg bg-gray-100 px-3 py-1 text-sm text-gray-700 transition hover:scale-105 hover:bg-gray-200 active:scale-95"
      >
        {{ copied() ? 'Copiado' : 'Copiar' }}
      </button>
      <button
        type="button"
        (click)="leaveRoom()"
        class="rounded-lg bg-red-500 px-3 py-1 text-sm text-white transition hover:scale-105 hover:bg-red-600 active:scale-95"
      >
        Salir
      </button>
    </div>
  `,
})
export class CallPage implements OnInit, OnDestroy {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly roomService = inject(RoomService)
  private readonly socketService = inject(SocketService)
  private readonly webrtcService = inject(WebrtcService)
  private readonly router = inject(Router)
  private readonly messageService = inject(MessageService)
  private readonly messagesContainer = viewChild<ElementRef<HTMLDivElement>>('messagesContainer')
  private readonly localVideo = viewChild<ElementRef<HTMLVideoElement>>('localVideo')
  private readonly remoteVideo = viewChild<ElementRef<HTMLVideoElement>>('remoteVideo')

  private destroyed = false
  private roomVerified = false

  readonly roomCode = input.required<string>()
  protected readonly copied = signal(false)
  protected readonly messages = this.messageService.messages
  /** Indica si el `RTCDataChannel` P2P del chat está abierto y listo para enviar mensajes. */
  protected readonly chatReady = this.messageService.canSend
  protected readonly draft = signal('')
  protected readonly localStream = signal<MediaStream | null>(null)
  /** Stream remoto recibido por WebRTC (`pc.ontrack`) y expuesto reactivamente por WebrtcService. */
  protected readonly remoteStream = this.webrtcService.remoteStream
  protected readonly mediaError = signal<string | null>(null)

  constructor() {
    effect(() => {
      if (this.messages().length === 0) return

      const container = this.messagesContainer()?.nativeElement
      if (container) {
        container.scrollTop = container.scrollHeight
      }
    })

    effect(() => {
      const video = this.localVideo()?.nativeElement
      const stream = this.localStream()
      if (!video) return

      video.srcObject = stream
      video.muted = true
      if (stream) {
        void video.play().catch(() => undefined)
      }
    })

    effect(() => {
      const video = this.remoteVideo()?.nativeElement
      const stream = this.remoteStream()
      if (!video) return

      video.srcObject = stream
      if (stream) {
        void video.play().catch(() => undefined)
      }
    })

    effect(() => {
      if (!this.isBrowser || this.roomVerified || !this.socketService.connected()) return

      const code = this.roomCode().toUpperCase()
      this.roomVerified = true

      if (this.roomService.room() === code) return

      void this.ensureJoinedRoom(code)
    })
  }

  ngOnInit(): void {
    if (!this.isBrowser) return
    void this.initializeMedia()
  }

  ngOnDestroy(): void {
    this.destroyed = true
    this.cleanupLocalMedia()
    // Cerramos la RTCPeerConnection activa al abandonar la pantalla de llamada
    this.webrtcService.closeConnection()
    this.messageService.clearMessages()
    this.roomService.leaveRoom()
  }

  private async ensureJoinedRoom(code: string): Promise<void> {
    const res = await this.roomService.joinRoom(code)
    if (!res.ok && !this.destroyed) {
      void this.router.navigate(['/'])
    }
  }

  private async initializeMedia(): Promise<void> {
    this.mediaError.set(null)

    try {
      this.cleanupLocalMedia()

      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      })

      if (this.destroyed) {
        this.stopStream(stream)
        return
      }

      this.localStream.set(stream)
      // Entregamos cámara y micrófono a WebrtcService para adjuntar las pistas (`addTrack`)
      // a la RTCPeerConnection y renegociar automáticamente si la conexión ya estaba establecida.
      this.webrtcService.setLocalStream(stream)
    } catch (err) {
      console.error('[CallPage] initializeMedia → error al obtener media:', err)
      this.mediaError.set('No se pudo acceder a la cámara o al micrófono.')
    }
  }

  /** Detiene las pistas locales de cámara/micrófono y limpia su referencia en WebrtcService. */
  private cleanupLocalMedia(): void {
    this.webrtcService.setLocalStream(null)

    const stream = this.localStream()
    if (!stream) return

    this.stopStream(stream)
    this.localStream.set(null)
  }

  private stopStream(stream: MediaStream): void {
    stream.getTracks().forEach((track) => {
      track.stop()
    })
  }

  /** Envía el texto del chat mediante el `RTCDataChannel` P2P si el canal está abierto. */
  protected sendMessage(event: Event): void {
    event.preventDefault()

    const text = this.draft().trim()
    if (!text) return

    if (this.messageService.sendMessage(text)) {
      this.draft.set('')
    }
  }

  protected async copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.roomCode().toUpperCase())
      this.copied.set(true)
      setTimeout(() => {
        this.copied.set(false)
      }, 1500)
    } catch {
      console.warn('[CallPage] No se pudo copiar el código al portapapeles')
    }
  }

  protected leaveRoom(): void {
    this.roomService.leaveRoom()
    void this.router.navigate(['/'])
  }
}
