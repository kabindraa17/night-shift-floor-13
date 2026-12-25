import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CCTV_CONSTANTS,
  EMPTY_SABOTAGE,
  MEETING_CONSTANTS,
  type ActionAck,
  type CctvPrivateState,
  type ChatMessage,
  type HostSettings,
  type MeetingView,
  type PlayerInputPacket,
  type PlayerPrivateState,
  type PrivateRolePacket,
  type RoomSummaryState,
  type SabotageKind,
  type SandboxCommand,
  type ShiftBotId
} from '@ns13/shared';
import { sound } from './audio/SoundEngine';
import { ElevatorLobby } from './components/ElevatorLobby';
import type { EliminatedCutsceneData } from './components/EliminatedCutscene';
import { LandingScreen } from './components/LandingScreen';
import type { HudSnapshotState } from './engine/GameCanvas';
import { SnapshotInterpolator } from './engine/Interpolator';
import type { ActiveFx, WorldDynamicState } from './engine/Renderer';
import type { GameActions } from './net/gameActions';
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

const INITIAL_WORLD: WorldDynamicState = {
  clock: null,
  bodies: [],
  footprints: [],
  lockdownWalls: [],
  visualProofs: [],
  sabotage: { ...EMPTY_SABOTAGE }
};

const INITIAL_HUD: HudSnapshotState = {
  taskBarPct: 0,
  clock: null,
  sabotage: { ...EMPTY_SABOTAGE }
};

export default function App() {
  const socketRef = useRef<GameSocket | null>(null);
  const interpolator = useMemo(() => new SnapshotInterpolator(), []);
  const worldRef = useRef<WorldDynamicState>({ ...INITIAL_WORLD });
  const fxRef = useRef<ActiveFx[]>([]);
  const lastHudJsonRef = useRef<string>(JSON.stringify(INITIAL_HUD));
  const cancellingTaskRef = useRef<boolean>(false);
  const cancelSafetyTimerRef = useRef<number | null>(null);

  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSummaryState | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [powerOutage, setPowerOutage] = useState(false);
  const [cctvCamerasActive, setCctvCamerasActive] = useState(false);
  const [cctvState, setCctvState] = useState<CctvPrivateState>(INITIAL_CCTV_STATE);
  const [rolePacket, setRolePacket] = useState<PrivateRolePacket | null>(null);
  const [roleRevealOpen, setRoleRevealOpen] = useState(false);
  const [privateState, setPrivateState] = useState<PlayerPrivateState | null>(null);
  const [meetingView, setMeetingView] = useState<MeetingView | null>(null);
  const [chatLog, setChatLog] = useState<ChatMessage[]>([]);
  const [hudState, setHudState] = useState<HudSnapshotState>(INITIAL_HUD);
  const [glitchActive, setGlitchActive] = useState(false);
  const [eliminatedCutscene, setEliminatedCutscene] = useState<EliminatedCutsceneData | null>(null);

  const initialRoomCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  }, []);

  const localPlayerIdRef = useRef<string | null>(null);
  localPlayerIdRef.current = localPlayerId;
  const gameModeRef = useRef<HostSettings['gameMode']>('power');
  if (room) {
    gameModeRef.current = room.settings.gameMode;
  }

  // Unlock procedural Web Audio on first user gesture
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(prev => (prev === msg ? null : prev)), 2800);
  }, []);

  const resetMatchClientState = useCallback(() => {
    setCctvState(INITIAL_CCTV_STATE);
    setRolePacket(null);
    setRoleRevealOpen(false);
    setPrivateState(null);
    setMeetingView(null);
    setChatLog([]);
    setHudState(INITIAL_HUD);
    setPowerOutage(false);
    setCctvCamerasActive(false);
    setGlitchActive(false);
    setEliminatedCutscene(null);
    worldRef.current = { ...INITIAL_WORLD };
    fxRef.current = [];
    lastHudJsonRef.current = JSON.stringify(INITIAL_HUD);
    cancellingTaskRef.current = false;
    if (cancelSafetyTimerRef.current !== null) {
      window.clearTimeout(cancelSafetyTimerRef.current);
      cancelSafetyTimerRef.current = null;
    }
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
      gameModeRef.current = nextRoom.settings.gameMode;
      setRoom(nextRoom);
      if (nextRoom.phase === 'lobby') {
        resetMatchClientState();
      } else if (nextRoom.phase !== 'playing') {
        setEliminatedCutscene(null);
      }
    });

    socket.on('game:privateRole', pkt => {
      setRolePacket(pkt);
      if (gameModeRef.current !== 'sandbox') {
        setRoleRevealOpen(true);
        setChatLog([]);
      }
    });

    socket.on('game:privateState', nextPriv => {
      if (cancellingTaskRef.current) {
        setPrivateState({ ...nextPriv, activeTaskNodeId: null });
      } else {
        setPrivateState(nextPriv);
      }
    });

    socket.on('meeting:state', view => {
      setMeetingView(view);
    });

    socket.on('chat:message', msg => {
      setChatLog(prev => [...prev, msg].slice(-MEETING_CONSTANTS.CHAT_HISTORY));
      if (msg.senderId !== localPlayerIdRef.current) {
        sound.play('chat_ping');
      }
    });

    socket.on('game:fx', fx => {
      const localPos = interpolator.getLocalPosition();
      const playPos = (sfx: 'medic_clang' | 'stun' | 'vent_open' | 'alert_beep' | 'task_click', maxDist = 560) => {
        if (localPos) {
          sound.playSpatial(sfx, fx.x - localPos.x, fx.y - localPos.y, maxDist);
        } else {
          sound.play(sfx);
        }
      };

      switch (fx.kind) {
        case 'clang':
          playPos('medic_clang', 600);
          break;
        case 'takedown':
          if (
            fx.victimId &&
            fx.victimId === localPlayerIdRef.current &&
            fx.attackerBotId &&
            fx.victimBotId
          ) {
            sound.play('takedown_victim');
            setEliminatedCutscene({
              attackerBotId: fx.attackerBotId,
              attackerName: fx.attackerName ?? 'Unknown',
              victimBotId: fx.victimBotId,
              victimName: fx.victimName ?? 'You',
              cause: fx.cause ?? 'takedown',
              killStyle: fx.killStyle ?? 'blade_slash',
              perspective: 'victim'
            });
          } else if (
            fx.attackerId &&
            fx.attackerId === localPlayerIdRef.current &&
            fx.attackerBotId &&
            fx.victimBotId
          ) {
            sound.play('takedown');
            setEliminatedCutscene({
              attackerBotId: fx.attackerBotId,
              attackerName: fx.attackerName ?? 'You',
              victimBotId: fx.victimBotId,
              victimName: fx.victimName ?? 'Target',
              cause: fx.cause ?? 'takedown',
              killStyle: fx.killStyle ?? 'blade_slash',
              perspective: 'killer'
            });
          } else {
            sound.play('takedown');
          }
          break;
        case 'stun':
          if (
            fx.victimId &&
            fx.victimId === localPlayerIdRef.current &&
            fx.attackerBotId &&
            fx.victimBotId
          ) {
            sound.play('takedown_victim');
            setEliminatedCutscene({
              attackerBotId: fx.attackerBotId,
              attackerName: fx.attackerName ?? 'Night Guard',
              victimBotId: fx.victimBotId,
              victimName: fx.victimName ?? 'You',
              cause: fx.cause ?? 'stun',
              killStyle: fx.killStyle ?? 'shock_baton',
              perspective: 'victim'
            });
          } else if (
            fx.attackerId &&
            fx.attackerId === localPlayerIdRef.current &&
            fx.attackerBotId &&
            fx.victimBotId
          ) {
            sound.play('stun');
            setEliminatedCutscene({
              attackerBotId: fx.attackerBotId,
              attackerName: fx.attackerName ?? 'You',
              victimBotId: fx.victimBotId,
              victimName: fx.victimName ?? 'Threat',
              cause: fx.cause ?? 'stun',
              killStyle: fx.killStyle ?? 'shock_baton',
              perspective: 'killer'
            });
          } else {
            playPos('stun', 600);
          }
          break;
        case 'vent_enter':
        case 'vent_exit':
          playPos('vent_open', 560);
          break;
        case 'vent_move':
          sound.play('vent_move');
          return;
        case 'alert_beep':
          playPos('alert_beep', 1200);
          break;
        case 'glitch':
          sound.play('glitch');
          setGlitchActive(true);
          window.setTimeout(() => setGlitchActive(false), 1000);
          return;
        case 'sweep':
          playPos('task_click', 480);
          break;
      }
      fxRef.current.push({ fx, startedAtMs: performance.now() });
    });

    socket.on('game:snapshot', snapshot => {
      setPowerOutage(snapshot.powerOutage);
      setCctvCamerasActive(snapshot.cctvCamerasActive);

      worldRef.current = {
        clock: snapshot.clock,
        bodies: snapshot.bodies,
        footprints: snapshot.footprints,
        lockdownWalls: snapshot.lockdownWalls,
        visualProofs: snapshot.visualProofs,
        sabotage: snapshot.sabotage
      };

      const nextHud: HudSnapshotState = {
        taskBarPct: Math.round(snapshot.taskBarPct * 100) / 100,
        clock: snapshot.clock,
        sabotage: {
          ...snapshot.sabotage,
          remainingSec: Math.ceil(snapshot.sabotage.remainingSec),
          repairProgress: Math.round(snapshot.sabotage.repairProgress * 100) / 100
        }
      };
      const json = JSON.stringify(nextHud);
      if (json !== lastHudJsonRef.current) {
        lastHudJsonRef.current = json;
        setHudState(nextHud);
      }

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
  }, [interpolator, showNotice, resetMatchClientState]);

  const actions = useMemo<GameActions>(() => {
    const notifyErr = (res: ActionAck) => {
      if (!res.ok && res.error) showNotice(res.error);
    };
    return {
      q: (targetId?: string) => {
        socketRef.current?.emit('action:q', targetId ? { targetId } : undefined, notifyErr);
      },
      primary: (targetId?: string) => {
        socketRef.current?.emit('action:primary', targetId ? { targetId } : undefined, notifyErr);
      },
      secondary: (targetId?: string) => {
        socketRef.current?.emit('action:secondary', targetId ? { targetId } : undefined, notifyErr);
      },
      shaftToggle: () => {
        socketRef.current?.emit('shaft:toggle', notifyErr);
      },
      shaftMove: (toShaftId: string) => {
        socketRef.current?.emit('shaft:move', { toShaftId }, notifyErr);
      },
      taskStart: (nodeId: string) =>
        new Promise<ActionAck>(resolve => {
          const sock = socketRef.current;
          if (!sock) {
            resolve({ ok: false, error: 'Not connected.' });
            return;
          }
          cancellingTaskRef.current = false;
          if (cancelSafetyTimerRef.current !== null) {
            window.clearTimeout(cancelSafetyTimerRef.current);
            cancelSafetyTimerRef.current = null;
          }
          sock.emit('task:start', { nodeId }, res => {
            notifyErr(res);
            resolve(res);
          });
        }),
      taskComplete: (nodeId: string, pin?: string) =>
        new Promise<ActionAck>(resolve => {
          const sock = socketRef.current;
          if (!sock) {
            resolve({ ok: false, error: 'Not connected.' });
            return;
          }
          sock.emit('task:complete', { nodeId, pin }, res => {
            if (!res.ok && res.error) showNotice(res.error);
            resolve(res);
          });
        }),
      taskCancel: () => {
        cancellingTaskRef.current = true;
        setPrivateState(prev => (prev ? { ...prev, activeTaskNodeId: null } : prev));
        if (cancelSafetyTimerRef.current !== null) {
          window.clearTimeout(cancelSafetyTimerRef.current);
        }
        cancelSafetyTimerRef.current = window.setTimeout(() => {
          cancellingTaskRef.current = false;
          cancelSafetyTimerRef.current = null;
        }, 1500);
        socketRef.current?.emit('task:cancel', () => {
          cancellingTaskRef.current = false;
          if (cancelSafetyTimerRef.current !== null) {
            window.clearTimeout(cancelSafetyTimerRef.current);
            cancelSafetyTimerRef.current = null;
          }
        });
      },
      sabotageTrigger: (kind: SabotageKind, roomId?: string) => {
        socketRef.current?.emit('sabotage:trigger', { kind, roomId }, notifyErr);
      },
      sabotageRepair: (active: boolean) => {
        socketRef.current?.emit('sabotage:repair', { active });
      },
      report: () => {
        socketRef.current?.emit('meeting:report', notifyErr);
      },
      emergency: () => {
        socketRef.current?.emit('meeting:emergency', notifyErr);
      },
      vote: (targetId: string) => {
        socketRef.current?.emit('meeting:vote', { targetId }, notifyErr);
      },
      sendChat: (text: string, quick = false) => {
        socketRef.current?.emit('chat:send', { text, quick }, notifyErr);
      },
      sandboxCmd: (cmd: SandboxCommand) => {
        if (cmd.kind === 'launch_task') {
          cancellingTaskRef.current = false;
          if (cancelSafetyTimerRef.current !== null) {
            window.clearTimeout(cancelSafetyTimerRef.current);
            cancelSafetyTimerRef.current = null;
          }
        }
        socketRef.current?.emit('sandbox:cmd', cmd, notifyErr);
      }
    };
  }, [showNotice]);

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
        resetMatchClientState();
        saveSessionSeat({
          roomCode: res.data.roomCode,
          playerId: res.data.playerId,
          reconnectToken: res.data.reconnectToken
        });
        setLocalPlayerId(res.data.playerId);
        setRoom(res.data.room);
      });
    },
    [interpolator, resetMatchClientState]
  );

  const handleQuickSandbox = useCallback(
    (playerName: string, botId: ShiftBotId) => {
      const socket = socketRef.current;
      if (!socket) return;
      const safeName = playerName.trim() || 'Tester';
      setBusy(true);
      setErrorMessage(null);
      socket.emit('room:create', { playerName: safeName, botId }, res => {
        if (!res.ok || !res.data) {
          setBusy(false);
          setErrorMessage(res.error ?? 'Failed to launch Tester Sandbox.');
          return;
        }
        interpolator.reset();
        resetMatchClientState();
        saveSessionSeat({
          roomCode: res.data.roomCode,
          playerId: res.data.playerId,
          reconnectToken: res.data.reconnectToken
        });
        gameModeRef.current = 'sandbox';
        setLocalPlayerId(res.data.playerId);
        setRoom(res.data.room);

        socket.emit(
          'lobby:updateSettings',
          { gameMode: 'sandbox', autoFillBots: true },
          settingsRes => {
            if (!settingsRes.ok) {
              setBusy(false);
              if (settingsRes.error) showNotice(settingsRes.error);
              return;
            }
            socket.emit('lobby:startMatch', startRes => {
              setBusy(false);
              if (!startRes.ok && startRes.error) {
                showNotice(startRes.error);
              }
            });
          }
        );
      });
    },
    [interpolator, resetMatchClientState, showNotice]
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
        resetMatchClientState();
        saveSessionSeat({
          roomCode: res.data.roomCode,
          playerId: res.data.playerId,
          reconnectToken: res.data.reconnectToken
        });
        setLocalPlayerId(res.data.playerId);
        setRoom(res.data.room);
      });
    },
    [interpolator, resetMatchClientState]
  );

  const handleLeaveRoom = useCallback(() => {
    socketRef.current?.emit('room:leave');
    clearSessionSeat();
    interpolator.reset();
    resetMatchClientState();
    setRoom(null);
    setLocalPlayerId(null);
  }, [interpolator, resetMatchClientState]);

  const handleSelectBot = useCallback(
    (botId: ShiftBotId) => {
      try {
        window.localStorage.setItem('ns13.playerColor', botId);
      } catch {
        // ignore storage errors
      }
      socketRef.current?.emit('lobby:selectBot', { botId }, res => {
        if (!res.ok && res.error) showNotice(res.error);
      });
    },
    [showNotice]
  );

  const handleUpdateName = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) {
        showNotice('Name cannot be empty.');
        return;
      }
      try {
        window.localStorage.setItem('ns13.playerName', trimmed);
      } catch {
        // ignore storage errors
      }
      socketRef.current?.emit('lobby:updateName', { name: trimmed }, res => {
        if (!res.ok && res.error) showNotice(res.error);
      });
    },
    [showNotice]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<HostSettings>) => {
      socketRef.current?.emit('lobby:updateSettings', patch, res => {
        if (!res.ok && res.error) showNotice(res.error);
      });
    },
    [showNotice]
  );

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

  const handleSwitchCctvCamera = useCallback(
    (cameraId: string) => {
      socketRef.current?.emit('cctv:switchCamera', { cameraId }, res => {
        if (!res.ok && res.error) showNotice(res.error);
      });
    },
    [showNotice]
  );

  const handleCloseCctv = useCallback(() => {
    socketRef.current?.emit('cctv:close');
  }, []);

  const handleSendInput = useCallback((packet: PlayerInputPacket) => {
    socketRef.current?.emit('player:input', packet);
  }, []);

  const handleDismissRoleReveal = useCallback(() => {
    setRoleRevealOpen(false);
  }, []);

  const handleDismissEliminatedCutscene = useCallback(() => {
    setEliminatedCutscene(null);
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
          rolePacket={rolePacket}
          roleRevealOpen={roleRevealOpen}
          privateState={privateState}
          meetingView={meetingView}
          chatLog={chatLog}
          hudState={hudState}
          worldRef={worldRef}
          fxRef={fxRef}
          glitchActive={glitchActive}
          eliminatedCutscene={eliminatedCutscene}
          actions={actions}
          onSelectBot={handleSelectBot}
          onUpdateName={handleUpdateName}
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
          onDismissRoleReveal={handleDismissRoleReveal}
          onDismissEliminatedCutscene={handleDismissEliminatedCutscene}
        />
      ) : (
        <LandingScreen
          connected={connected}
          initialRoomCode={initialRoomCode}
          errorMessage={errorMessage}
          busy={busy}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onQuickSandbox={handleQuickSandbox}
        />
      )}
    </>
  );
}
