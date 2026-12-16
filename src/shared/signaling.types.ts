export type CreateRoomResponse =
  | {
      ok: true
      roomCode: string
    }
  | {
      ok: false
      error: string
    }

export type JoinRoomResponse =
  | {
      ok: true
      roomCode: string
    }
  | {
      ok: false
      error: string
    }

export interface SessionDescriptionPayload {
  roomCode: string
  sdp: RTCSessionDescriptionInit
}

export interface IceCandidatePayload {
  roomCode: string
  candidate: RTCIceCandidateInit
}

export interface PeerEventPayload {
  peerId: string
}

export interface ClientToServerEvents {
  'create-room': (callback: (response: CreateRoomResponse) => void) => void
  'join-room': (roomCode: string, callback: (response: JoinRoomResponse) => void) => void
  offer: (payload: SessionDescriptionPayload) => void
  answer: (payload: SessionDescriptionPayload) => void
  'ice-candidate': (payload: IceCandidatePayload) => void
  'leave-room': () => void
}

export interface ServerToClientEvents {
  'peer-joined': (payload: PeerEventPayload) => void
  'peer-left': (payload: PeerEventPayload) => void
  offer: (payload: SessionDescriptionPayload) => void
  answer: (payload: SessionDescriptionPayload) => void
  'ice-candidate': (payload: IceCandidatePayload) => void
}
