import { inject, Injectable, signal } from '@angular/core'
import type { CreateRoomResponse, JoinRoomResponse } from '../../shared/signaling.types'
import { SocketService } from './socket.service'

const TIMEOUT_MS = 5000

@Injectable({
  providedIn: 'root',
})
export class RoomService {
  private readonly socketService = inject(SocketService)
  private readonly _room = signal<string | null>(null)

  readonly room = this._room.asReadonly()

  async createRoom(): Promise<CreateRoomResponse> {
    const socket = this.socketService.socket()
    if (!socket?.connected) {
      return { ok: false, error: 'Sin conexión con el servidor' }
    }

    try {
      const res = await this.withTimeout(socket.emitWithAck('create-room'))
      if (res.ok) this._room.set(res.roomCode)
      return res
    } catch {
      return { ok: false, error: 'El servidor no respondió a tiempo' }
    }
  }

  async joinRoom(roomCode: string): Promise<JoinRoomResponse> {
    const code = roomCode.trim().toUpperCase()
    if (!code) {
      return { ok: false, error: 'Introduce un código de sala' }
    }

    const socket = this.socketService.socket()
    if (!socket?.connected) {
      return { ok: false, error: 'Sin conexión con el servidor' }
    }

    try {
      const res = await this.withTimeout(socket.emitWithAck('join-room', code))
      if (res.ok) this._room.set(res.roomCode)
      return res
    } catch {
      return { ok: false, error: 'El servidor no respondió a tiempo' }
    }
  }

  leaveRoom(): void {
    if (!this._room()) return
    this.socketService.socket()?.emit('leave-room')
    this._room.set(null)
  }

  private withTimeout<T>(promise: Promise<T>): Promise<T> {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error('timeout'))
        }, TIMEOUT_MS)
      }),
    ])
  }
}
