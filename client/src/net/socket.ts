import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@ns13/shared';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SESSION_KEY = 'ns13_reconnect_seat_v1';

export interface StoredSeat {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
}

export function getServerUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  if (import.meta.env.PROD && typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'http://localhost:3001';
}

export function createGameSocket(): GameSocket {
  return io(getServerUrl(), {
    autoConnect: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 15,
    reconnectionDelay: 600,
    reconnectionDelayMax: 4000
  });
}

export function saveSessionSeat(seat: StoredSeat): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(seat));
  } catch {
    // Ignore storage errors
  }
}

export function loadSessionSeat(): StoredSeat | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSeat>;
    if (parsed.roomCode && parsed.playerId && parsed.reconnectToken) {
      return parsed as StoredSeat;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSessionSeat(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}
