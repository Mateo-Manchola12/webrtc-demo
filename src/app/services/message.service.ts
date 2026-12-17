import { inject, Injectable, signal } from '@angular/core'
import { SocketService } from './socket.service'

export interface ChatMessage {
  id: number
  sender: 'local' | 'remote' | 'system'
  text: string
  time: Date
}

@Injectable({
  providedIn: 'root',
})
export class MessageService {
  private readonly socketService = inject(SocketService)
  private nextId = 1

  private readonly _messages = signal<ChatMessage[]>([])
  readonly messages = this._messages.asReadonly()

  constructor() {
    this.registerSocketEvents()
  }

  private registerSocketEvents(): void {
    const socket = this.socketService.socket()
    if (!socket) return

    socket.on('peer-joined', () => {
      this.addMessage('system', 'Una nueva persona se ha unido a la sala.')
    })

    socket.on('peer-left', () => {
      this.addMessage('system', 'La otra persona ha salido de la sala.')
    })
  }

  sendMessage(text: string): void {
    this.addMessage('local', text)
  }

  addRemoteMessage(text: string): void {
    this.addMessage('remote', text)
  }

  clearMessages(): void {
    this._messages.set([])
  }

  private addMessage(sender: ChatMessage['sender'], text: string): void {
    this._messages.update((messages) => [
      ...messages,
      {
        id: this.nextId++,
        sender,
        text,
        time: new Date(),
      },
    ])
  }
}
