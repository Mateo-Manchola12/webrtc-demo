import { Component, inject, signal } from '@angular/core'
import { Router } from '@angular/router'
import { RoomService } from '../services/room.service'
import { SocketService } from '../services/socket.service'

@Component({
  selector: 'app-main',
  template: `
    <div class="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div class="w-full max-w-md space-y-6 rounded-2xl border border-gray-200 bg-white p-10 shadow-sm">
        <div class="space-y-1 text-center">
          <h1 class="text-2xl font-semibold text-gray-800">¡Bienvenido!</h1>
          <p class="text-sm text-gray-600">Crea una nueva sala o únete a una existente para comenzar.</p>
        </div>

        @if (!joinMode()) {
          <div class="grid grid-cols-2 gap-3">
            <button
              type="button"
              [disabled]="loading()"
              (click)="onCreateRoom()"
              class="rounded-lg bg-blue-500 px-4 py-2.5 font-medium text-white transition hover:scale-105 hover:bg-blue-600 active:scale-95 disabled:opacity-50"
            >
              {{ loading() ? 'Creando...' : 'Crear Sala' }}
            </button>
            <button
              type="button"
              [disabled]="loading()"
              (click)="openJoinMode()"
              class="rounded-lg bg-green-500 px-4 py-2.5 font-medium text-white transition hover:scale-105 hover:bg-green-600 active:scale-95 disabled:opacity-50"
            >
              Unirse a Sala
            </button>
          </div>
        } @else {
          <form class="space-y-3" (submit)="onJoinRoom($event, roomInput.value)">
            <input
              #roomInput
              type="text"
              maxlength="6"
              placeholder="Código de sala"
              (input)="error.set(null)"
              class="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-center font-mono tracking-widest uppercase focus:border-blue-500 focus:outline-none"
            />
            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                [disabled]="loading()"
                (click)="closeJoinMode()"
                class="rounded-lg border border-gray-300 px-4 py-2.5 font-medium text-gray-700 transition hover:scale-105 hover:bg-gray-100 active:scale-95 disabled:opacity-50"
              >
                Volver
              </button>
              <button
                type="submit"
                [disabled]="loading()"
                class="rounded-lg bg-green-500 px-4 py-2.5 font-medium text-white transition hover:scale-105 hover:bg-green-600 active:scale-95 disabled:opacity-50"
              >
                {{ loading() ? 'Uniéndose...' : 'Unirse' }}
              </button>
            </div>
          </form>
        }

        @if (error()) {
          <p class="rounded-lg bg-red-50 px-3 py-2 text-center text-sm text-red-600">{{ error() }}</p>
        } @else if (!connected()) {
          <p class="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-800">
            Conectando con el servidor de señalización...
          </p>
        }
      </div>
    </div>
  `,
})
export class MainPage {
  private readonly roomService = inject(RoomService)
  private readonly socketService = inject(SocketService)
  private readonly router = inject(Router)

  protected readonly connected = this.socketService.connected
  protected readonly joinMode = signal(false)
  protected readonly loading = signal(false)
  protected readonly error = signal<string | null>(null)

  protected openJoinMode(): void {
    this.error.set(null)
    this.joinMode.set(true)
  }

  protected closeJoinMode(): void {
    this.error.set(null)
    this.joinMode.set(false)
  }

  protected async onCreateRoom(): Promise<void> {
    this.error.set(null)
    this.loading.set(true)

    const res = await this.roomService.createRoom()
    this.loading.set(false)

    if (!res.ok) {
      this.error.set(res.error)
      return
    }

    await this.router.navigate(['/', res.roomCode])
  }

  protected async onJoinRoom(event: Event, code: string): Promise<void> {
    event.preventDefault()
    this.error.set(null)
    this.loading.set(true)

    const res = await this.roomService.joinRoom(code)
    this.loading.set(false)

    if (!res.ok) {
      this.error.set(res.error)
      return
    }

    await this.router.navigate(['/', res.roomCode])
  }
}
