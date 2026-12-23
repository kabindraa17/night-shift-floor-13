import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CCTV_CONSTANTS,
  type CctvPrivateState,
  type HostSettings,
  type PlayerInputPacket,
  type RoomSummaryState,
  type ShiftBotId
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

const INITIAL_CCTV_STATE: CctvPrivateState = {
  active: false,
  source: null,
  activeCameraId: null,
  remainingSec: 0,
  maxDurationSec: CCTV_CONSTANTS.DESK_MAX_SEC,
  deskCooldownSec: 0,
  portableCooldownSec: 0,
  blackoutStatic: false
};

export default function App() {
  const socketRef = useRef<GameSocket | null>(null);
  const interpolator = useMemo(() => new SnapshotInterpolator(), []);

  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSummaryState | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [powerOutage, setPowerOutage] = useState(false);
  const [cctvCamerasActive, setCctvCamerasActive] = useState(false);
  const [cctvState, setCctvState] = useState<CctvPrivateState>(INITIAL_CCTV_STATE);

  const initialRoomCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  }, []);

  const localPlayerIdRef = useRef<string | null>(null);
  localPlayerIdRef.current = localPlayerId;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(prev => (prev === msg ? null : prev)), 2800);
  }, []);

  useEffect(() => {
    const socket = createGameSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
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
      setPowerOutage(snapshot.powerOutage);
      setCctvCamerasActive(snapshot.cctvCamerasActive);
      if (localPlayerIdRef.current) {
        interpolator.pushSnapshot(snapshot, localPlayerIdRef.current, performance.now());
      }
    });

    socket.on('cctv:privateState', nextCctv => {
      setCctvState(nextCctv);
    });

    socket.on('room:notice', payload => {
      showNotice(payload.message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [interpolator, showNotice]);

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
        setCctvState(INITIAL_CCTV_STATE);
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
        setCctvState(INITIAL_CCTV_STATE);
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
    socketRef.current?.emit('room:leave');
    clearSessionSeat();
    interpolator.reset();
    setCctvState(INITIAL_CCTV_STATE);
    setRoom(null);
    setLocalPlayerId(null);
  }, [interpolator]);

  const handleSelectBot = useCallback((botId: ShiftBotId) => {
    socketRef.current?.emit('lobby:selectBot', { botId }, res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleUpdateSettings = useCallback((patch: Partial<HostSettings>) => {
    socketRef.current?.emit('lobby:updateSettings', patch, res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleAddBot = useCallback(() => {
    socketRef.current?.emit('lobby:addBot', res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleRemoveBot = useCallback(() => {
    socketRef.current?.emit('lobby:removeBot', res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleStartMatch = useCallback(() => {
    socketRef.current?.emit('lobby:startMatch', res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleReturnToLobby = useCallback(() => {
    socketRef.current?.emit('lobby:returnToLobby', res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleOpenCctvDesk = useCallback(() => {
    socketRef.current?.emit('cctv:open', { source: 'desk' }, res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleSwitchCctvCamera = useCallback((cameraId: string) => {
    socketRef.current?.emit('cctv:switchCamera', { cameraId }, res => {
      if (!res.ok && res.error) showNotice(res.error);
    });
  }, [showNotice]);

  const handleCloseCctv = useCallback(() => {
    socketRef.current?.emit('cctv:close');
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
          powerOutage={powerOutage}
          cctvCamerasActive={cctvCamerasActive}
          cctvState={cctvState}
          onSelectBot={handleSelectBot}
          onUpdateSettings={handleUpdateSettings}
          onAddBot={handleAddBot}
          onRemoveBot={handleRemoveBot}
          onStartMatch={handleStartMatch}
          onReturnToLobby={handleReturnToLobby}
          onLeaveRoom={handleLeaveRoom}
          onSendInput={handleSendInput}
          onOpenCctvDesk={handleOpenCctvDesk}
          onSwitchCctvCamera={handleSwitchCctvCamera}
          onCloseCctv={handleCloseCctv}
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
