import { DatePipe } from '@angular/common'
import type { OnInit } from '@angular/core'
import { Component, effect, type ElementRef, inject, input, signal, viewChild } from '@angular/core'
import { Router } from '@angular/router'
import { MessageService } from '../services/message.service'
import { RoomService } from '../services/room.service'

@Component({
  selector: 'app-call',
  imports: [DatePipe],
  template: `
    <div class="grid h-screen grid-cols-[auto_1fr] grid-rows-2 gap-4 bg-gray-50 p-4">
      <!-- Camera 1 - Remote-->
      <div class="row-start-1 aspect-4/3 rounded-2xl border border-gray-200 bg-white shadow-sm">
        <video autoplay playsinline class="h-full w-full rounded-2xl object-cover" #remoteVideo></video>
      </div>

      <!-- Camera 2 - Local -->
      <div class="row-start-2 aspect-4/3 rounded-2xl border border-gray-200 bg-white shadow-sm">
        <video autoplay muted playsinline class="h-full w-full rounded-2xl object-cover" #localVideo></video>
      </div>

      <!-- Chat -->
      <section
        aria-label="Chat de la sala"
        class="col-start-2 row-span-2 flex min-h-0 flex-col rounded-2xl border border-gray-200 bg-white shadow-sm"
      >
        <header class="border-b border-gray-200 px-6 py-6">
          <h2 class="text-lg font-semibold text-gray-800">Chat</h2>
          <p class="text-sm text-gray-600">Mensajes de la sala</p>
        </header>

        <div
          #messagesContainer
          role="log"
          aria-live="polite"
          aria-label="Mensajes del chat"
          class="flex-1 space-y-3 overflow-y-auto p-6"
        >
          @for (message of messages(); track message.id) {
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
          } @empty {
            <div class="flex h-full items-center justify-center">
              <p class="text-center text-sm text-gray-500">Todavía no hay mensajes. ¡Escribe el primero!</p>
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
            placeholder="Escribe un mensaje..."
            [value]="draft()"
            (input)="draft.set(messageInput.value)"
            class="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm text-gray-800 placeholder:text-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
          />
          <button
            type="submit"
            [disabled]="!draft().trim()"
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
export class CallPage implements OnInit {
  private readonly roomService = inject(RoomService)
  private readonly router = inject(Router)
  private readonly messageService = inject(MessageService)
  private readonly messagesContainer = viewChild<ElementRef<HTMLDivElement>>('messagesContainer')

  readonly roomCode = input.required<string>()
  protected readonly copied = signal(false)
  protected readonly messages = this.messageService.messages
  protected readonly draft = signal('')

  private readonly localVideo = viewChild<ElementRef<HTMLVideoElement>>('localVideo')
  private localStream: MediaStream | null = null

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
      if (video) {
        video.srcObject = this.localStream
      }
    })
  }

  ngOnInit() {
    void this.initializeMedia()
  }

  private async initializeMedia() {
    try {
      this.cleanupLocalMedia()

      this.localStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      })

      const localVideoEl = this.localVideo()?.nativeElement
      if (localVideoEl) {
        localVideoEl.srcObject = this.localStream
        localVideoEl.muted = true
        void localVideoEl.play()
      }
    } catch (err) {
      console.error('[CallPage] initializeMedia → error al obtener media:', err)
    }
  }

  private cleanupLocalMedia() {
    if (!this.localStream) return

    this.localStream.getTracks().forEach((track) => {
      track.stop()
    })

    this.localStream = null
  }

  protected sendMessage(event: Event): void {
    event.preventDefault()

    const text = this.draft().trim()
    if (!text) return

    this.messageService.sendMessage(text)
    this.draft.set('')
  }

  protected async copyCode(): Promise<void> {
    await navigator.clipboard.writeText(this.roomCode().toUpperCase())
    this.copied.set(true)
    setTimeout(() => {
      this.copied.set(false)
    }, 1500)
  }

  protected leaveRoom(): void {
    this.roomService.leaveRoom()
    void this.router.navigate(['/'])
  }
}
