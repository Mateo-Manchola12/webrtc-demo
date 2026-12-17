import { inject, Injectable, signal } from '@angular/core'
import { SocketService } from './socket.service'
interface ChatMessage {
  id: number
  sender: 'local' | 'remote'
  text: string
  time: Date
}

@Injectable({
  providedIn: 'root',
})
export class MessageService {
  private readonly socketService = inject(SocketService)

  private readonly _messages = signal<ChatMessage[]>([])
  readonly messages = this._messages.asReadonly()

  constructor() {
    this.registerSocketEvents()
  }

  registerSocketEvents() {
    const socket = this.socketService.socket()
    if (!socket) return

    socket.on('peer-joined', () => {
      this._messages.update((messages) =>
        messages.concat({
          id: messages.length + 1,
          sender: 'remote',
          text: 'Una nueva persona se ha unido.',
          time: new Date(),
        }),
      )
    })
  }

  sendMessage(text: string) {
    this._messages.update((messages) =>
      messages.concat({
        id: messages.length + 1,
        sender: 'local',
        text,
        time: new Date(),
      }),
    )
  }
}
