import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  HostSettings,
  PlayerInputPacket,
  RoomSummaryState,
  ShiftBotId
} from '@ns13/shared';
import { ElevatorLobby } from './components/ElevatorLobby';
import { LandingScreen } from './components/LandingScreen';
import { SnapshotInterpolator } from './engine/Interpolator';
import {
  clearSessionSeat,
  createGameSocket,
  loadSessionSeat,
  saveSessionSeat,
  type GameSocket
} from './net/socket';

export default function App() {
  const socketRef = useRef<GameSocket | null>(null);
  const interpolator = useMemo(() => new SnapshotInterpolator(), []);

  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSummaryState | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);

  const initialRoomCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  }, []);

  const localPlayerIdRef = useRef<string | null>(null);
  localPlayerIdRef.current = localPlayerId;

  useEffect(() => {
    const socket = createGameSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      // Automatic 30s grace-period seat restoration from sessionStorage
      const saved = loadSessionSeat();
      if (saved) {
        socket.emit(
          'room:reconnect',
          { roomCode: saved.roomCode, reconnectToken: saved.reconnectToken },
          res => {
            if (res.ok && res.data) {
              setLocalPlayerId(res.data.playerId);
              setRoom(res.data.room);
              setErrorMessage(null);
            } else {
              clearSessionSeat();
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', nextRoom => {
      setRoom(nextRoom);
    });

    socket.on('game:snapshot', snapshot => {
      if (localPlayerIdRef.current) {
        interpolator.pushSnapshot(snapshot, localPlayerIdRef.current, performance.now());
      }
    });

    socket.on('room:notice', payload => {
      setNotice(payload.message);
      window.setTimeout(() => setNotice(prev => (prev === payload.message ? null : prev)), 2800);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [interpolator]);

  const handleCreateRoom = useCallback(
    (playerName: string, botId: ShiftBotId) => {
      const socket = socketRef.current;
      if (!socket) return;
      setBusy(true);
      setErrorMessage(null);
      socket.emit('room:create', { playerName, botId }, res => {
        setBusy(false);
        if (!res.ok || !res.data) {
          setErrorMessage(res.error ?? 'Failed to create room.');
          return;
        }
        interpolator.reset();
        saveSessionSeat({
          roomCode: res.data.roomCode,
          playerId: res.data.playerId,
          reconnectToken: res.data.reconnectToken
        });
        setLocalPlayerId(res.data.playerId);
        setRoom(res.data.room);
      });
    },
    [interpolator]
  );

  const handleJoinRoom = useCallback(
    (roomCode: string, playerName: string, botId: ShiftBotId) => {
      const socket = socketRef.current;
      if (!socket) return;
      setBusy(true);
      setErrorMessage(null);
      socket.emit('room:join', { roomCode, playerName, botId }, res => {
        setBusy(false);
        if (!res.ok || !res.data) {
          setErrorMessage(res.error ?? 'Failed to join room.');
          return;
        }
        interpolator.reset();
        saveSessionSeat({
          roomCode: res.data.roomCode,
          playerId: res.data.playerId,
          reconnectToken: res.data.reconnectToken
        });
        setLocalPlayerId(res.data.playerId);
        setRoom(res.data.room);
      });
    },
    [interpolator]
  );

  const handleLeaveRoom = useCallback(() => {
    const socket = socketRef.current;
    socket?.emit('room:leave');
    clearSessionSeat();
    interpolator.reset();
    setRoom(null);
    setLocalPlayerId(null);
  }, [interpolator]);

  const handleSelectBot = useCallback((botId: ShiftBotId) => {
    socketRef.current?.emit('lobby:selectBot', { botId }, res => {
      if (!res.ok && res.error) setNotice(res.error);
    });
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<HostSettings>) => {
    socketRef.current?.emit('lobby:updateSettings', patch, res => {
      if (!res.ok && res.error) setNotice(res.error);
    });
  }, []);

  const handleAddBot = useCallback(() => {
    socketRef.current?.emit('lobby:addBot', res => {
      if (!res.ok && res.error) setNotice(res.error);
    });
  }, []);

  const handleRemoveBot = useCallback(() => {
    socketRef.current?.emit('lobby:removeBot', res => {
      if (!res.ok && res.error) setNotice(res.error);
    });
  }, []);

  const handleStartMatch = useCallback(() => {
    socketRef.current?.emit('lobby:startMatch', res => {
      if (!res.ok && res.error) setNotice(res.error);
    });
  }, []);

  const handleSendInput = useCallback((packet: PlayerInputPacket) => {
    socketRef.current?.emit('player:input', packet);
  }, []);

  return (
    <>
      {notice && (
        <div className="pointer-events-none fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-cyan-400/40 bg-night-panel px-4 py-2 font-mono text-xs font-bold text-cyan-200 shadow-2xl">
          {notice}
        </div>
      )}

      {room && localPlayerId ? (
        <ElevatorLobby
          room={room}
          localPlayerId={localPlayerId}
          interpolator={interpolator}
          onSelectBot={handleSelectBot}
          onUpdateSettings={handleUpdateSettings}
          onAddBot={handleAddBot}
          onRemoveBot={handleRemoveBot}
          onStartMatch={handleStartMatch}
          onLeaveRoom={handleLeaveRoom}
          onSendInput={handleSendInput}
        />
      ) : (
        <LandingScreen
          connected={connected}
          initialRoomCode={initialRoomCode}
          errorMessage={errorMessage}
          busy={busy}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
        />
      )}
    </>
  );
}
