import { randomInt } from 'node:crypto'
import type { Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from './shared/signaling.types'

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const ROOM_CODE_LENGTH = 6
const MAX_PEERS_PER_ROOM = 2

type SignalingServer = Server<ClientToServerEvents, ServerToClientEvents>
type SignalingSocket = Socket<ClientToServerEvents, ServerToClientEvents>

function generateRoomCode(existingRooms: ReadonlyMap<string, Set<string>>): string {
  let code: string

  do {
    code = Array.from(
      { length: ROOM_CODE_LENGTH },
      () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
    ).join('')
  } while (existingRooms.has(code))

  return code
}

function normalizeRoomCode(roomCode: string): string {
  return roomCode.trim().toUpperCase()
}

export function setupSignaling(httpServer: HttpServer): SignalingServer {
  const io: SignalingServer = new Server(httpServer, {
    cors: {
      origin: ['http://localhost:4200', 'http://localhost:4000'],
    },
  })

  // Estado en memoria: roomCode -> conjunto de socketIds dentro de la sala
  const rooms = new Map<string, Set<string>>()
  // Índice inverso para limpiar rápido cuando un socket sale o se desconecta
  const socketToRoom = new Map<string, string>()

  const leaveCurrentRoom = (socket: SignalingSocket): void => {
    const roomCode = socketToRoom.get(socket.id)
    if (!roomCode) {
      return
    }

    socketToRoom.delete(socket.id)
    void socket.leave(roomCode)

    const members = rooms.get(roomCode)
    if (!members) {
      return
    }

    members.delete(socket.id)
    socket.to(roomCode).emit('peer-left', { peerId: socket.id })

    if (members.size === 0) {
      rooms.delete(roomCode)
      console.info(`[signaling] Sala ${roomCode} eliminada (vacía)`)
    } else {
      console.info(`[signaling] ${socket.id} salió de la sala ${roomCode}`)
    }
  }

  const isMemberOfRoom = (socketId: string, roomCode: string): boolean => {
    return socketToRoom.get(socketId) === normalizeRoomCode(roomCode)
  }

  io.on('connection', (socket) => {
    console.info(`[signaling] Cliente conectado: ${socket.id}`)

    socket.on('create-room', (callback) => {
      leaveCurrentRoom(socket)

      const roomCode = generateRoomCode(rooms)
      rooms.set(roomCode, new Set([socket.id]))
      socketToRoom.set(socket.id, roomCode)
      void socket.join(roomCode)

      console.info(`[signaling] Sala creada: ${roomCode} por ${socket.id}`)
      callback({ ok: true, roomCode })
    })

    socket.on('join-room', (rawRoomCode, callback) => {
      const roomCode = normalizeRoomCode(rawRoomCode)
      const members = rooms.get(roomCode)

      if (!members) {
        callback({ ok: false, error: 'La sala no existe' })
        return
      }

      if (members.has(socket.id)) {
        callback({ ok: true, roomCode })
        return
      }

      if (members.size >= MAX_PEERS_PER_ROOM) {
        callback({ ok: false, error: 'La sala está llena (máximo 2 participantes)' })
        return
      }

      leaveCurrentRoom(socket)

      members.add(socket.id)
      socketToRoom.set(socket.id, roomCode)
      void socket.join(roomCode)

      console.info(`[signaling] ${socket.id} se unió a la sala ${roomCode}`)
      callback({ ok: true, roomCode })

      // Avisamos al creador de la sala para que inicie la negociación WebRTC (Offer)
      socket.to(roomCode).emit('peer-joined', { peerId: socket.id })
    })

    socket.on('offer', (payload) => {
      const roomCode = normalizeRoomCode(payload.roomCode)
      if (!isMemberOfRoom(socket.id, roomCode)) {
        return
      }
      socket.to(roomCode).emit('offer', { roomCode, sdp: payload.sdp })
    })

    socket.on('answer', (payload) => {
      const roomCode = normalizeRoomCode(payload.roomCode)
      if (!isMemberOfRoom(socket.id, roomCode)) {
        return
      }
      socket.to(roomCode).emit('answer', { roomCode, sdp: payload.sdp })
    })

    socket.on('ice-candidate', (payload) => {
      const roomCode = normalizeRoomCode(payload.roomCode)
      if (!isMemberOfRoom(socket.id, roomCode)) {
        return
      }
      socket.to(roomCode).emit('ice-candidate', { roomCode, candidate: payload.candidate })
    })

    socket.on('leave-room', () => {
      leaveCurrentRoom(socket)
    })

    socket.on('disconnect', () => {
      leaveCurrentRoom(socket)
      console.info(`[signaling] Cliente desconectado: ${socket.id}`)
    })
  })

  return io
}
