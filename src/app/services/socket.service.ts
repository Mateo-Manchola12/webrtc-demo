import { isPlatformBrowser } from '@angular/common'
import { inject, Injectable, PLATFORM_ID } from '@angular/core'
import { io, type Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/signaling.types'

export type SignalingSocket = Socket<ServerToClientEvents, ClientToServerEvents>

@Injectable({
  providedIn: 'root',
})
export class SocketService {
  private readonly _socket: SignalingSocket | null

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      this._socket = null
      return
    }

    const url = window.location.port === '4200' ? 'http://localhost:4000' : window.location.origin
    this._socket = io(url, { transports: ['websocket'] })
  }

  socket(): SignalingSocket | null {
    return this._socket
  }
}
