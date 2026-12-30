import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Shield } from 'lucide-react';
import {
  CCTV_CONSTANTS,
  EMOTES,
  MEETING_CONSTANTS,
  NIGHT_CONSTANTS,
  OFFER_RULES,
  PLAYER_SPEED,
  POWER_CONSTANTS,
  ROLE_SPECS,
  SABOTAGE_CONSTANTS,
  SERVER_TICK_MS,
  SHIFT_BOT_MAP,
  SOCIAL_CONSTANTS,
  roleCanTakedown,
  type ArenaBlueprint,
  type FloorChangeView,
  type CctvPrivateState,
  type ChatMessage,
  type EmoteId,
  type GameModeOption,
  type MatchOutcome,
  type MeetingView,
  type PlayerInputPacket,
  type PlayerPrivateState,
  type PlayerPublicState,
  type PrivateRolePacket,
  type RoomPhase,
  type SabotageState,
  type SandboxState,
  type ShiftClockView,
  type Vec2,
  type VisionStyleOption
} from '@ns13/shared';
import { sound } from '../audio/SoundEngine';
import { ManagerHeartbeat } from '../audio/managerHeartbeat';
import { useGameAudio } from '../audio/useGameAudio';
import { AbilityHud } from '../components/AbilityHud';
import { EmoteWheel } from '../components/EmoteWheel';
import { SpectateBar } from '../components/SpectateBar';
import { CctvHud } from '../components/CctvHud';
import { EliminatedCutscene, type EliminatedCutsceneData } from '../components/EliminatedCutscene';
import { EndScreen } from '../components/EndScreen';
import { EvidenceHud } from '../components/EvidenceHud';
import { GhostChatPanel } from '../components/GhostChatPanel';
import { GhostPanel } from '../components/GhostPanel';
import { IntelFeed } from '../components/IntelFeed';
import { MeetingModal } from '../components/MeetingModal';
import { ElevatorNotice, useFloorNews } from '../components/ElevatorNotice';
import { Minimap } from '../components/Minimap';
import { MobileTouchControls } from '../components/MobileTouchControls';
import { PunishmentBadge } from '../components/PunishmentBadge';
import { RoleRevealOverlay } from '../components/RoleRevealOverlay';
import { SabotageBanner } from '../components/SabotageBanner';
import { SabotageMenu } from '../components/SabotageMenu';
import { SandboxPanel } from '../components/SandboxPanel';
import { StealthControls } from '../components/StealthControls';
import { SecretGoalToast, useGoalToast } from '../components/SecretGoal';
import { TaskListPanel } from '../components/TaskListPanel';
import { TaskCompletedToast, type TaskToastData } from '../components/tasks/TaskCompletedToast';
import { GuidedShift } from '../components/GuidedShift';
import { GUIDED_VOTE_TIP } from '../components/guidedSteps';
import { OfferHud } from '../components/OfferHud';
import { PairJobPanel } from '../components/PairJobPanel';
import { RadioFeed, RadioPanel } from '../components/RadioPanel';
import { TaskModal } from '../components/tasks/TaskModal';
import type { GameActions } from '../net/gameActions';
import { actionForCode, isMoveAction, keyLabel, moveKeysLabel } from '../settings/bindings';
import { getSettings, isReducedMotion, useSettings } from '../settings/settings';
import type { RenderedPlayer, SnapshotInterpolator } from './Interpolator';
import { computeInteraction, evidenceInReach, type InteractionTarget } from './interactions';
import { ventInDirection } from './ventSteer';
import {
  GameRenderer,
  WORLD_ZOOM,
  findNearestQTarget,
  type ActiveFx,
  type TapMoveIndicator,
  type WorldDynamicState
} from './Renderer';

export interface HudSnapshotState {
  taskBarPct: number;
  clock: ShiftClockView | null;
  sabotage: SabotageState;
}

interface GameCanvasProps {
  arena: ArenaBlueprint;
  floorChange: FloorChangeView | null;
  phase: RoomPhase;
  outcome: MatchOutcome | null;
  roomPlayers: PlayerPublicState[];
  isHost: boolean;
  gameMode: GameModeOption;
  sandbox: SandboxState | null;
  /** The guided first shift, which replaces the sandbox panel. */
  guided: boolean;
  visionStyle: VisionStyleOption;
  /** The Night Manager is on, so sneaking, the light switch and lures matter. */
  nightManager: boolean;
  powerOutage: boolean;
  cctvCamerasActive: boolean;
  cctvState: CctvPrivateState;
  rolePacket: PrivateRolePacket | null;
  roleRevealOpen: boolean;
  privateState: PlayerPrivateState | null;
  meetingView: MeetingView | null;
  chatLog: ChatMessage[];
  hudState: HudSnapshotState;
  worldRef: MutableRefObject<WorldDynamicState>;
  fxRef: MutableRefObject<ActiveFx[]>;
  glitchActive: boolean;
  eliminatedCutscene: EliminatedCutsceneData | null;
  touchControlsEnabled: boolean;
  /** True while a dialog from outside the match covers the canvas, so keys must not reach the game. */
  inputBlocked: boolean;
  localPlayerId: string;
  interpolator: SnapshotInterpolator;
  actions: GameActions;
  onSendInput: (packet: PlayerInputPacket) => void;
  onOpenCctvDesk: () => void;
  onSwitchCctvCamera: (cameraId: string) => void;
  onCloseCctv: () => void;
  onDismissRoleReveal: () => void;
  onDismissEliminatedCutscene: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onRoomNameChange?: (roomName: string) => void;
}

/** Takedown FX older than this no longer shake or flash the screen in the renderer. */
const IMPACT_FLASH_MS = 260;
/** A vent hop that has not been confirmed after this long may be asked for again. */
const VENT_HOP_WAIT_MS = 400;
/** Holding the emote key this long turns it into hold-and-release. */
const EMOTE_HOLD_MS = 260;

function isDigitCode(code: string): number {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return m ? Number(m[1]) - 1 : -1;
}

/** Appends the color each viewer already sees, so it never gives away a disguise. */
function withColorName(p: RenderedPlayer): RenderedPlayer {
  const color = SHIFT_BOT_MAP[p.disguisedAsBotId ?? p.botId].colorName;
  // Bots are named after their color already
  const label = (name: string) => (name.startsWith(color) ? name : `${name} · ${color}`);
  return {
    ...p,
    name: label(p.name),
    disguisedName: p.disguisedName ? label(p.disguisedName) : null
  };
}

export function GameCanvas({
  arena,
  floorChange,
  phase,
  outcome,
  roomPlayers,
  isHost,
  gameMode,
  sandbox,
  guided,
  visionStyle,
  nightManager,
  powerOutage,
  cctvCamerasActive,
  cctvState,
  rolePacket,
  roleRevealOpen,
  privateState,
  meetingView,
  chatLog,
  hudState,
  worldRef,
  fxRef,
  glitchActive,
  eliminatedCutscene,
  touchControlsEnabled,
  inputBlocked,
  localPlayerId,
  interpolator,
  actions,
  onSendInput,
  onOpenCctvDesk,
  onSwitchCctvCamera,
  onCloseCctv,
  onDismissRoleReveal,
  onDismissEliminatedCutscene,
  onReturnToLobby,
  onLeaveRoom,
  onRoomNameChange
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const floorNews = useFloorNews(floorChange);
  const renderer = useMemo(() => new GameRenderer(), []);
  const keysRef = useRef<Set<string>>(new Set());
  /** The last vent hop asked for, so a second press waits until the first has arrived. */
  const ventHopRef = useRef<{ fromId: string; atMs: number } | null>(null);
  /** The joystick hops once per flick: it has to come back to the middle first. */
  const ventStickReadyRef = useRef(false);
  const mouseWorldRef = useRef<Vec2>({ x: arena.width / 2, y: arena.height / 2 });
  const cameraRef = useRef<Vec2>({ x: arena.width / 2, y: arena.height / 2 });
  const seqRef = useRef(0);
  const localPlayerRef = useRef<RenderedPlayer | undefined>(undefined);
  const aimAngleRef = useRef(0);
  const lastRoomNameRef = useRef(arena.name);
  const repairingKeyRef = useRef(false);
  const lastFootstepMsRef = useRef(0);
  const touchMoveRef = useRef<{ mx: number; my: number }>({ mx: 0, my: 0 });
  const touchAimRef = useRef<number | null>(null);
  const lastPlayersRef = useRef<RenderedPlayer[]>([]);
  const hoveredTargetIdRef = useRef<string | null>(null);
  const tapMoveRef = useRef<TapMoveIndicator | null>(null);
  const autoTargetRef = useRef<
    | { kind: 'kill'; targetId: string; startedAtMs: number }
    | { kind: 'primary'; targetId: string; startedAtMs: number }
    | { kind: 'secondary'; targetId: string; startedAtMs: number }
    | { kind: 'report'; bodyId: string; x: number; y: number; startedAtMs: number }
    | { kind: 'task'; nodeId: string; x: number; y: number; startedAtMs: number }
    | { kind: 'evidence'; id: string; x: number; y: number; startedAtMs: number }
    | { kind: 'bell'; x: number; y: number; startedAtMs: number }
    | { kind: 'cctv'; x: number; y: number; startedAtMs: number }
    | { kind: 'shaft'; x: number; y: number; startedAtMs: number }
    | null
  >(null);

  const [minimapOpen, setMinimapOpen] = useState(false);
  const [minimapPos, setMinimapPos] = useState<Vec2 | null>(null);
  const [minimapAim, setMinimapAim] = useState(0);
  const [sabotageMenuOpen, setSabotageMenuOpen] = useState(false);
  const [reportAvailable, setReportAvailable] = useState(false);
  const [qTargetAvailable, setQTargetAvailable] = useState(false);
  const [currentRoomLabel, setCurrentRoomLabel] = useState(arena.name);
  const [roomBanner, setRoomBanner] = useState<string | null>(null);
  const roomBannerTimerRef = useRef<number | null>(null);
  const [interactionUi, setInteractionUi] = useState<InteractionTarget | null>(null);
  const [taskToast, setTaskToast] = useState<TaskToastData | null>(null);
  const taskToastTimerRef = useRef<number | null>(null);
  const goalToast = useGoalToast(phase, privateState, rolePacket);
  const localTaskDismissedRef = useRef(false);
  const { bindings } = useSettings();

  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const emoteWheelOpenRef = useRef(false);
  emoteWheelOpenRef.current = emoteWheelOpen;
  const hoveredEmoteRef = useRef<EmoteId | null>(null);
  const emoteKeyDownAtRef = useRef<number | null>(null);

  // Refs feed the input loop, state feeds the buttons
  const lightOffRef = useRef(false);
  const [lightOff, setLightOff] = useState(false);
  const sneakLockedRef = useRef(false);
  const [sneakLocked, setSneakLocked] = useState(false);
  const setLight = useCallback((off: boolean) => {
    lightOffRef.current = off;
    setLightOff(off);
  }, []);
  const lockSneak = useCallback((on: boolean) => {
    sneakLockedRef.current = on;
    setSneakLocked(on);
  }, []);
  useEffect(() => {
    if (phase === 'playing' || phase === 'meeting') return;
    setLight(false);
    lockSneak(false);
  }, [phase, setLight, lockSneak]);

  const [wordPickerOpen, setWordPickerOpen] = useState(false);
  const [radioOpen, setRadioOpen] = useState(false);

  // Ghosts can follow a living player. The ref drives the camera; the state drives the bar.
  const spectateIdRef = useRef<string | null>(null);
  const spectatePosRef = useRef<Vec2 | null>(null);
  const [spectateName, setSpectateName] = useState<string | null>(null);

  const stopSpectating = useCallback(() => {
    if (spectateIdRef.current === null) return;
    spectateIdRef.current = null;
    spectatePosRef.current = null;
    setSpectateName(null);
  }, []);

  const cycleSpectate = useCallback(
    (step: 1 | -1) => {
      const local = localPlayerRef.current;
      if (!local || local.alive) return;
      const living = lastPlayersRef.current
        .filter(p => p.alive && !p.isLocal)
        .sort((a, b) => a.id.localeCompare(b.id));
      if (living.length === 0) {
        stopSpectating();
        return;
      }
      const at = living.findIndex(p => p.id === spectateIdRef.current);
      const next = living[at < 0 ? (step === 1 ? 0 : living.length - 1) : (at + step + living.length) % living.length];
      tapMoveRef.current = null;
      autoTargetRef.current = null;
      spectateIdRef.current = next.id;
      spectatePosRef.current = { x: next.x, y: next.y };
      setSpectateName(next.name);
    },
    [stopSpectating]
  );

  const sendEmote = useCallback(
    (emote: EmoteId) => {
      setEmoteWheelOpen(false);
      actions.emote(emote);
    },
    [actions]
  );

  useGameAudio({
    theme: arena.theme,
    phase,
    powerOutage,
    sabotageKind: hudState.sabotage.kind,
    clock: hudState.clock,
    meetingView,
    outcome,
    privateState,
    localPlayerId
  });

  const activeTaskNodeId = privateState?.activeTaskNodeId ?? null;
  useEffect(() => {
    localTaskDismissedRef.current = false;
  }, [activeTaskNodeId]);

  const activeTask = useMemo(() => {
    if (!privateState || !activeTaskNodeId) return null;
    return privateState.tasks.find(t => !t.completed && t.nextNodeId === activeTaskNodeId) ?? null;
  }, [privateState, activeTaskNodeId]);

  const propsRef = useRef({
    arena,
    phase,
    visionStyle,
    nightManager,
    powerOutage,
    cctvCamerasActive,
    cctvState,
    privateState,
    sabotageMenuOpen,
    inputBlocked,
    actions,
    onOpenCctvDesk,
    onSwitchCctvCamera,
    onCloseCctv,
    onRoomNameChange
  });
  propsRef.current = {
    arena,
    phase,
    visionStyle,
    nightManager,
    powerOutage,
    cctvCamerasActive,
    cctvState,
    privateState,
    sabotageMenuOpen,
    inputBlocked,
    actions,
    onOpenCctvDesk,
    onSwitchCctvCamera,
    onCloseCctv,
    onRoomNameChange
  };

  useEffect(() => {
    setMinimapOpen(false);
    setEmoteWheelOpen(false);
    setRadioOpen(false);
    stopSpectating();
    if (phase !== 'playing') {
      setSabotageMenuOpen(false);
      setReportAvailable(false);
      if (repairingKeyRef.current) {
        repairingKeyRef.current = false;
        actions.sabotageRepair(false);
      }
    }
  }, [phase, actions, stopSpectating]);

  // Keys held when a dialog opens would otherwise stay down until pressed again
  useEffect(() => {
    if (!inputBlocked) return;
    keysRef.current.clear();
    setEmoteWheelOpen(false);
    if (repairingKeyRef.current) {
      repairingKeyRef.current = false;
      actions.sabotageRepair(false);
    }
  }, [inputBlocked, actions]);

  const handleTaskComplete = useCallback(
    async (nodeId: string, pin?: string) => {
      const completedTask = propsRef.current.privateState?.tasks.find(
        t => !t.completed && t.nextNodeId === nodeId
      );
      const res = await actions.taskComplete(nodeId, pin);
      if (res.ok && completedTask) {
        const isFinalStep = completedTask.stepIndex + 1 >= completedTask.steps;
        const headline = isFinalStep
          ? 'TASK COMPLETED!'
          : `STEP ${completedTask.stepIndex + 1}/${completedTask.steps} COMPLETE!`;
        const toastId = Date.now();
        setTaskToast({ id: toastId, headline, taskName: completedTask.name });
        if (taskToastTimerRef.current !== null) {
          window.clearTimeout(taskToastTimerRef.current);
        }
        taskToastTimerRef.current = window.setTimeout(() => {
          setTaskToast(prev => (prev?.id === toastId ? null : prev));
        }, 2200);
      }
      return res;
    },
    [actions]
  );

  const handleTaskCancel = useCallback(() => {
    localTaskDismissedRef.current = true;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    actions.taskCancel();
  }, [actions]);

  const handleTaskFail = useCallback(() => {
    if (propsRef.current.nightManager) actions.night({ kind: 'task_failed' });
  }, [actions]);

  const handleTouchMoveChange = useCallback((mx: number, my: number) => {
    touchMoveRef.current = { mx, my };
  }, []);

  const handleTouchAimChange = useCallback((angle: number | null) => {
    touchAimRef.current = angle;
  }, []);

  const steerVent = useCallback((x: number, y: number) => {
    const cur = propsRef.current;
    const fromId = cur.privateState?.inShaftId;
    if (cur.phase !== 'playing' || cur.inputBlocked || cur.sabotageMenuOpen || !fromId) return;
    const now = performance.now();
    const last = ventHopRef.current;
    if (last && last.fromId === fromId && now - last.atMs < VENT_HOP_WAIT_MS) return;
    const toId = ventInDirection(cur.arena.shafts, fromId, { x, y });
    if (!toId) return;
    ventHopRef.current = { fromId, atMs: now };
    cur.actions.shaftMove(toId);
  }, []);

  const handleTouchInteractDown = useCallback(() => {
    const cur = propsRef.current;
    const inter = computeInteraction(
      localPlayerRef.current,
      cur.arena,
      cur.privateState,
      worldRef.current.sabotage,
      cur.cctvState,
      worldRef.current.night.evidence
    );
    if (!inter) return;
    if (inter.kind === 'cctv_close') {
      cur.onCloseCctv();
    } else if (inter.kind === 'repair') {
      repairingKeyRef.current = true;
      cur.actions.sabotageRepair(true);
    } else if (inter.kind === 'task' && inter.nodeId) {
      void cur.actions.taskStart(inter.nodeId);
    } else if (inter.kind === 'evidence' && inter.nodeId) {
      cur.actions.night({ kind: 'evidence_collect', id: inter.nodeId });
    } else if (inter.kind === 'phone') {
      cur.actions.night({ kind: 'phone_answer' });
    } else if (inter.kind === 'help') {
      cur.actions.night({ kind: 'pair_help' });
    } else if (inter.kind === 'emergency') {
      cur.actions.emergency();
    } else if (inter.kind === 'cctv_desk') {
      cur.onOpenCctvDesk();
    }
  }, [worldRef]);

  const handleTouchInteractUp = useCallback(() => {
    if (repairingKeyRef.current) {
      repairingKeyRef.current = false;
      propsRef.current.actions.sabotageRepair(false);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target !== null &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'));
      if (isTextInput) {
        return;
      }

      // Leave browser shortcuts such as Ctrl+R alone
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const cur = propsRef.current;
      if (cur.inputBlocked) return;

      // Disable all gameplay hotkeys during meetings
      if (cur.phase === 'meeting') return;

      const action = actionForCode(getSettings().bindings, e.code);

      if (action === 'sabotage' && cur.phase === 'playing') {
        e.preventDefault();
        if (!e.repeat && cur.privateState && ROLE_SPECS[cur.privateState.role].canSabotage && cur.privateState.alive) {
          setSabotageMenuOpen(prev => !prev);
        }
        return;
      }

      keysRef.current.add(e.code);

      if (emoteWheelOpenRef.current) {
        const pick = EMOTES[isDigitCode(e.code)];
        if (pick) {
          sendEmote(pick.id);
          return;
        }
        if (e.code === 'Escape') {
          setEmoteWheelOpen(false);
          return;
        }
      }

      if (action === 'map' && !e.repeat) {
        setMinimapOpen(prev => !prev);
        return;
      }

      if (e.code === 'Escape') {
        setWordPickerOpen(false);
        setRadioOpen(false);
        if (cur.sabotageMenuOpen) {
          setSabotageMenuOpen(false);
          return;
        }
        if (cur.cctvState.active) {
          cur.onCloseCctv();
          return;
        }
      }

      if (action === 'emote' && (cur.phase === 'playing' || cur.phase === 'lobby')) {
        const taskOpen = Boolean(cur.privateState?.activeTaskNodeId) && !localTaskDismissedRef.current;
        if (!e.repeat && !taskOpen) {
          hoveredEmoteRef.current = null;
          emoteKeyDownAtRef.current = performance.now();
          setEmoteWheelOpen(prev => !prev);
        }
        return;
      }

      if (cur.phase !== 'playing') return;

      // Works with a task open too, since a lit console is easy to spot
      if (action === 'light') {
        if (!e.repeat && cur.nightManager && cur.privateState?.alive) setLight(!lightOffRef.current);
        return;
      }

      if (cur.privateState?.activeTaskNodeId && !localTaskDismissedRef.current) {
        const isMoveKey = isMoveAction(action);

        // Esc always cancels; a fresh interact or move key cancels immediately (ignoring OS key-repeat so holding a move key while interacting won't cancel)
        if (e.code === 'Escape' || (!e.repeat && (action === 'interact' || isMoveKey))) {
          if (e.code === 'Escape' || e.code.startsWith('Arrow')) {
            e.preventDefault();
          }
          localTaskDismissedRef.current = true;
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          cur.actions.taskCancel();
        }
        return;
      }

      // Number keys: CCTV cameras (1-4) OR Shaft links (1-3)
      if (!e.repeat) {
        const idx = isDigitCode(e.code);
        const call = cur.privateState?.night.offer?.call;
        if (call && idx >= 0 && idx <= 1) {
          if (idx === 1 || call.terms) cur.actions.night({ kind: 'offer_reply', accept: idx === 0 });
          return;
        }
        if (idx >= 0) {
          if (cur.cctvState.active && cur.arena.cctvCameras[idx]) {
            cur.onSwitchCctvCamera(cur.arena.cctvCameras[idx].id);
            return;
          }
          if (cur.privateState?.inShaftId && cur.privateState.shaftLinks[idx]) {
            cur.actions.shaftMove(cur.privateState.shaftLinks[idx]);
            return;
          }
        }
      }

      // In a vent the move keys hop to the linked vent on that side
      if (cur.privateState?.inShaftId && isMoveAction(action)) {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        if (!e.repeat) {
          steerVent(
            action === 'moveLeft' ? -1 : action === 'moveRight' ? 1 : 0,
            action === 'moveUp' ? -1 : action === 'moveDown' ? 1 : 0
          );
        }
        return;
      }

      if (action === 'interact' && !e.repeat) {
        const inter = computeInteraction(
          localPlayerRef.current,
          cur.arena,
          cur.privateState,
          worldRef.current.sabotage,
          cur.cctvState,
          worldRef.current.night.evidence
        );
        if (!inter) return;
        if (inter.kind === 'cctv_close') {
          cur.onCloseCctv();
        } else if (inter.kind === 'repair') {
          repairingKeyRef.current = true;
          cur.actions.sabotageRepair(true);
        } else if (inter.kind === 'task' && inter.nodeId) {
          void cur.actions.taskStart(inter.nodeId);
        } else if (inter.kind === 'evidence' && inter.nodeId) {
          cur.actions.night({ kind: 'evidence_collect', id: inter.nodeId });
        } else if (inter.kind === 'phone') {
          cur.actions.night({ kind: 'phone_answer' });
        } else if (inter.kind === 'help') {
          cur.actions.night({ kind: 'pair_help' });
        } else if (inter.kind === 'emergency') {
          cur.actions.emergency();
        } else if (inter.kind === 'cctv_desk') {
          cur.onOpenCctvDesk();
        }
        return;
      }

      if (e.repeat) return;

      if (action === 'radio') {
        if (cur.privateState?.alive && !cur.cctvState.active) setRadioOpen(prev => !prev);
      } else if (action === 'report') {
        cur.actions.report();
      } else if (action === 'takedown') {
        cur.actions.q();
      } else if (action === 'primary') {
        cur.actions.primary();
      } else if (action === 'secondary') {
        cur.actions.secondary();
      } else if (action === 'shaft') {
        cur.actions.shaftToggle();
      } else if (action === 'lure') {
        if (cur.privateState && cur.privateState.night.lureCooldownSec !== null) cur.actions.night({ kind: 'lure' });
      } else if (cur.privateState && !cur.privateState.alive) {
        if (action === 'haunt') cur.actions.haunt();
        else if (action === 'knock') cur.actions.night({ kind: 'ghost_knock' });
        else if (action === 'write') setWordPickerOpen(prev => !prev);
        else if (action === 'spectate') cycleSpectate(1);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      const action = actionForCode(getSettings().bindings, e.code);
      if (action === 'emote' && emoteKeyDownAtRef.current !== null) {
        // Hold, point, release: a quick tap leaves the wheel open instead
        const held = performance.now() - emoteKeyDownAtRef.current >= EMOTE_HOLD_MS;
        emoteKeyDownAtRef.current = null;
        if (held && emoteWheelOpenRef.current) {
          if (hoveredEmoteRef.current) sendEmote(hoveredEmoteRef.current);
          else setEmoteWheelOpen(false);
        }
      }
      if (action === 'interact' && repairingKeyRef.current) {
        repairingKeyRef.current = false;
        propsRef.current.actions.sabotageRepair(false);
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
      if (repairingKeyRef.current) {
        repairingKeyRef.current = false;
        propsRef.current.actions.sabotageRepair(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [worldRef, sendEmote, cycleSpectate, setLight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getMoveVec = () => {
      const cur = propsRef.current;
      if (
        cur.cctvState.active ||
        Boolean(cur.privateState?.inShaftId) ||
        (Boolean(cur.privateState?.activeTaskNodeId) && !localTaskDismissedRef.current) ||
        cur.sabotageMenuOpen ||
        cur.inputBlocked ||
        cur.phase === 'meeting' ||
        cur.phase === 'ended'
      ) {
        return { mx: 0, my: 0 };
      }
      const k = keysRef.current;
      let mx = 0;
      let my = 0;
      const b = getSettings().bindings;
      if (k.has(b.moveUp) || k.has('ArrowUp')) my -= 1;
      if (k.has(b.moveDown) || k.has('ArrowDown')) my += 1;
      if (k.has(b.moveLeft) || k.has('ArrowLeft')) mx -= 1;
      if (k.has(b.moveRight) || k.has('ArrowRight')) mx += 1;
      if (mx !== 0 || my !== 0) {
        stopSpectating();
        tapMoveRef.current = null;
        autoTargetRef.current = null;
        return { mx, my };
      }
      if (Math.hypot(touchMoveRef.current.mx, touchMoveRef.current.my) > 0.1) {
        stopSpectating();
        tapMoveRef.current = null;
        autoTargetRef.current = null;
        return { mx: touchMoveRef.current.mx, my: touchMoveRef.current.my };
      }

      const local = localPlayerRef.current;
      const now = performance.now();

      // Auto-approach tapped target (enemy for Tap-to-Kill, downed body, task, vent, bell, CCTV)
      const auto = autoTargetRef.current;
      if (auto && local) {
        if (now - auto.startedAtMs > 5500) {
          autoTargetRef.current = null;
        } else if (auto.kind === 'kill' || auto.kind === 'primary' || auto.kind === 'secondary') {
          const target = lastPlayersRef.current.find(p => p.id === auto.targetId && p.alive && !p.inShaft);
          if (!target) {
            autoTargetRef.current = null;
          } else {
            const dx = target.x - local.x;
            const dy = target.y - local.y;
            const dist = Math.hypot(dx, dy);
            const priv = cur.privateState;
            const reqRange =
              auto.kind === 'kill'
                ? priv?.role === 'night_guard'
                  ? POWER_CONSTANTS.STUN_RANGE - 8
                  : POWER_CONSTANTS.TAKEDOWN_RANGE - 8
                : auto.kind === 'secondary'
                  ? POWER_CONSTANTS.AUDIT_RANGE - 8
                  : POWER_CONSTANTS.SHIELD_RANGE - 8;
            if (dist <= reqRange) {
              autoTargetRef.current = null;
              if (auto.kind === 'kill') cur.actions.q(target.id);
              else if (auto.kind === 'primary') cur.actions.primary(target.id);
              else cur.actions.secondary(target.id);
              return { mx: 0, my: 0 };
            }
            return { mx: dx / dist, my: dy / dist };
          }
        } else {
          const dx = auto.x - local.x;
          const dy = auto.y - local.y;
          const dist = Math.hypot(dx, dy);
          const reqRange =
            auto.kind === 'report'
              ? MEETING_CONSTANTS.REPORT_RANGE - 12
              : auto.kind === 'bell'
                ? MEETING_CONSTANTS.EMERGENCY_RANGE - 10
                : auto.kind === 'cctv'
                  ? CCTV_CONSTANTS.DESK_INTERACT_RADIUS - 10
                  : auto.kind === 'shaft'
                    ? POWER_CONSTANTS.SHAFT_RANGE - 8
                    : auto.kind === 'evidence'
                      ? NIGHT_CONSTANTS.EVIDENCE_PICKUP_RADIUS - 12
                      : POWER_CONSTANTS.TASK_INTERACT_RADIUS - 12;
          if (dist <= reqRange) {
            autoTargetRef.current = null;
            if (auto.kind === 'report') cur.actions.report();
            else if (auto.kind === 'task') void cur.actions.taskStart(auto.nodeId);
            else if (auto.kind === 'evidence') cur.actions.night({ kind: 'evidence_collect', id: auto.id });
            else if (auto.kind === 'bell') cur.actions.emergency();
            else if (auto.kind === 'cctv') cur.onOpenCctvDesk();
            else if (auto.kind === 'shaft') cur.actions.shaftToggle();
            return { mx: 0, my: 0 };
          }
          return { mx: dx / dist, my: dy / dist };
        }
      }

      // Smooth Tap-to-Move on floor
      const tap = tapMoveRef.current;
      if (tap && local) {
        const dx = tap.x - local.x;
        const dy = tap.y - local.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 14 || now - tap.startedAtMs > 4500) {
          tapMoveRef.current = null;
          return { mx: 0, my: 0 };
        }
        return { mx: dx / dist, my: dy / dist };
      }

      return { mx: 0, my: 0 };
    };

    const getAimAngle = (localPlayer?: RenderedPlayer): number => {
      if (touchAimRef.current !== null) return touchAimRef.current;
      const tm = touchMoveRef.current;
      if (Math.hypot(tm.mx, tm.my) > 0.2) {
        return Math.atan2(tm.my, tm.mx);
      }
      if (!localPlayer) return aimAngleRef.current;
      return Math.atan2(mouseWorldRef.current.y - localPlayer.y, mouseWorldRef.current.x - localPlayer.x);
    };

    const isSneaking = () => {
      const cur = propsRef.current;
      return (
        cur.nightManager &&
        cur.phase === 'playing' &&
        cur.privateState?.alive === true &&
        (sneakLockedRef.current || keysRef.current.has(getSettings().bindings.sneak))
      );
    };

    const heartbeat = new ManagerHeartbeat();

    const inputTimer = window.setInterval(() => {
      const stick = touchMoveRef.current;
      const push = Math.hypot(stick.mx, stick.my);
      if (push < 0.3) {
        ventStickReadyRef.current = true;
      } else if (!propsRef.current.privateState?.inShaftId) {
        ventStickReadyRef.current = false;
      } else if (push > 0.6 && ventStickReadyRef.current) {
        ventStickReadyRef.current = false;
        steerVent(stick.mx, stick.my);
      }

      const { mx, my } = getMoveVec();
      seqRef.current += 1;
      onSendInput({
        seq: seqRef.current,
        moveX: mx,
        moveY: my,
        aimAngle: aimAngleRef.current,
        sneak: isSneaking(),
        lightOff: lightOffRef.current
      });
    }, SERVER_TICK_MS);

    const hudPollTimer = window.setInterval(() => {
      if (propsRef.current.phase === 'playing') {
        heartbeat.update(worldRef.current.night.managerDread, performance.now());
      }
      const local = localPlayerRef.current;
      const cur = propsRef.current;
      if (local) {
        setMinimapPos({ x: local.x, y: local.y });
        setMinimapAim(aimAngleRef.current);

        if (cur.phase === 'playing' && local.alive && !cur.privateState?.inShaftId && !cur.cctvState.active) {
          const canRep =
            !cur.privateState?.night.offer &&
            worldRef.current.sabotage.kind !== 'meltdown' &&
            !worldRef.current.clock?.thirteenthHourSec &&
            worldRef.current.bodies.some(
              b => Math.hypot(b.x - local.x, b.y - local.y) <= MEETING_CONSTANTS.REPORT_RANGE
            );
          setReportAvailable(canRep);
          const qTgt = findNearestQTarget(
            local,
            cur.privateState,
            lastPlayersRef.current,
            hoveredTargetIdRef.current
          );
          setQTargetAvailable(Boolean(qTgt));
        } else {
          setReportAvailable(false);
          setQTargetAvailable(false);
        }

        const inter =
          cur.phase === 'playing'
            ? computeInteraction(local, cur.arena, cur.privateState, worldRef.current.sabotage, cur.cctvState, worldRef.current.night.evidence)
            : null;
        setInteractionUi(inter);
      }
    }, 100);

    let rafId = 0;
    let lastFrameMs = performance.now();

    const frame = (nowMs: number) => {
      const cur = propsRef.current;
      const dtSec = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
      lastFrameMs = nowMs;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const { mx, my } = getMoveVec();
      const sampledBefore = interpolator.samplePlayers(localPlayerId, nowMs);
      const localBefore = sampledBefore.find(p => p.isLocal);
      aimAngleRef.current = getAimAngle(localBefore);

      const isGhostNoClip = Boolean(localBefore && !localBefore.alive);
      interpolator.predictLocal(
        mx,
        my,
        aimAngleRef.current,
        dtSec,
        cur.arena,
        worldRef.current.lockdownWalls,
        isGhostNoClip,
        isSneaking() && !isGhostNoClip ? PLAYER_SPEED * NIGHT_CONSTANTS.SNEAK_SPEED_FACTOR : PLAYER_SPEED
      );
      const players = interpolator.samplePlayers(localPlayerId, nowMs);
      const local = players.find(p => p.isLocal);
      localPlayerRef.current = local;

      // Procedural footstep cadence every 0.3s while living local player moves in playing
      if (
        cur.phase === 'playing' &&
        local &&
        local.alive &&
        (mx !== 0 || my !== 0) &&
        !isSneaking() &&
        nowMs - lastFootstepMsRef.current >= 300
      ) {
        lastFootstepMsRef.current = nowMs;
        sound.play('footstep');
      }

      if (local) {
        const foundRoom = cur.arena.rooms.find(
          r => local.x >= r.x && local.x <= r.x + r.width && local.y >= r.y && local.y <= r.y + r.height
        );
        const nextRoomName = foundRoom ? foundRoom.name : cur.arena.name;
        if (nextRoomName !== lastRoomNameRef.current) {
          lastRoomNameRef.current = nextRoomName;
          setCurrentRoomLabel(nextRoomName);
          cur.onRoomNameChange?.(nextRoomName);
          if (cur.phase === 'playing' && foundRoom) {
            setRoomBanner(foundRoom.name);
            if (roomBannerTimerRef.current !== null) {
              window.clearTimeout(roomBannerTimerRef.current);
            }
            roomBannerTimerRef.current = window.setTimeout(() => {
              setRoomBanner(null);
              roomBannerTimerRef.current = null;
            }, 2200);
          }
        }
      }

      const watchedCam =
        cur.cctvState.active && cur.cctvState.activeCameraId
          ? cur.arena.cctvCameras.find(c => c.id === cur.cctvState.activeCameraId)
          : undefined;

      if (spectateIdRef.current !== null) {
        const followed = players.find(p => p.id === spectateIdRef.current);
        if (local?.alive || followed?.alive === false) {
          stopSpectating();
        } else if (followed) {
          // While they are in a vent the snapshot hides them, so the camera waits where they were last seen
          spectatePosRef.current = { x: followed.x, y: followed.y };
        }
      }
      const focus = watchedCam ?? spectatePosRef.current ?? local;
      const camTargetX = focus ? focus.x : cur.arena.width / 2;
      const camTargetY = focus ? focus.y : cur.arena.height / 2;

      cameraRef.current.x += (camTargetX - cameraRef.current.x) * Math.min(1, dtSec * 11);
      cameraRef.current.y += (camTargetY - cameraRef.current.y) * Math.min(1, dtSec * 11);

      const interaction =
        cur.phase === 'playing'
          ? computeInteraction(local, cur.arena, cur.privateState, worldRef.current.sabotage, cur.cctvState, worldRef.current.night.evidence)
          : null;

      if (fxRef.current.length > 0) {
        fxRef.current = fxRef.current.filter(
          item =>
            nowMs - item.startedAtMs <=
            (item.fx.kind === 'haunt' ? SOCIAL_CONSTANTS.HAUNT_FLICKER_SEC * 1000 : 1000)
        );
      }

      // Compute decaying tactile camera micro-shake & zoom punch from recent takedown / stun / clang / vent FX
      const calm = isReducedMotion();
      let shakeMag = 0;
      let zoomPunch = 0;
      for (const item of calm ? [] : fxRef.current) {
        const age = nowMs - item.startedAtMs;
        if (age < 0) continue;
        if (item.fx.kind === 'takedown' && age < 380) {
          shakeMag = Math.max(shakeMag, 9.5 * (1 - age / 380));
          zoomPunch = Math.max(zoomPunch, 0.13 * (1 - age / 380));
        } else if (item.fx.kind === 'stun' && age < 320) {
          shakeMag = Math.max(shakeMag, 7.0 * (1 - age / 320));
          zoomPunch = Math.max(zoomPunch, 0.1 * (1 - age / 320));
        } else if (item.fx.kind === 'clang' && age < 220) {
          shakeMag = Math.max(shakeMag, 5.5 * (1 - age / 220));
        } else if (
          (item.fx.kind === 'vent_enter' || item.fx.kind === 'vent_exit') &&
          age < 150 &&
          local &&
          Math.hypot(item.fx.x - local.x, item.fx.y - local.y) < 120
        ) {
          shakeMag = Math.max(shakeMag, 2.4 * (1 - age / 150));
        }
      }
      const shakeX = shakeMag > 0.1 ? Math.sin(nowMs * 0.095) * shakeMag : 0;
      const shakeY = shakeMag > 0.1 ? Math.cos(nowMs * 0.123) * shakeMag : 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.render({
        ctx,
        viewWidth: rect.width,
        viewHeight: rect.height,
        cameraX: cameraRef.current.x + shakeX,
        cameraY: cameraRef.current.y + shakeY,
        timeSec: nowMs / 1000,
        nowMs,
        arena: cur.arena,
        phase: cur.phase,
        players: getSettings().colorNames ? players.map(withColorName) : players,
        localPlayer: local,
        privateState: cur.privateState,
        lightOff: lightOffRef.current,
        world: worldRef.current,
        interaction,
        // Starting impacts past their flash window skips the renderer's own shake and flash
        fxList: calm
          ? fxRef.current.map(item =>
              item.fx.kind === 'takedown' || item.fx.kind === 'stun' || item.fx.kind === 'clang'
                ? { ...item, startedAtMs: Math.min(item.startedAtMs, nowMs - IMPACT_FLASH_MS) }
                : item
            )
          : fxRef.current,
        visionStyle: cur.visionStyle,
        powerOutage: cur.powerOutage,
        cctvCamerasActive: cur.cctvCamerasActive,
        cctvState: cur.cctvState,
        hoveredTargetId: hoveredTargetIdRef.current,
        autoChaseTargetId:
          autoTargetRef.current &&
          (autoTargetRef.current.kind === 'kill' ||
            autoTargetRef.current.kind === 'primary' ||
            autoTargetRef.current.kind === 'secondary')
            ? autoTargetRef.current.targetId
            : null,
        tapMoveTarget: tapMoveRef.current,
        zoomPunch
      });
      lastPlayersRef.current = players.filter(p => renderer.visibleIds.has(p.id));

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    const toWorldCoords = (e: PointerEvent): Vec2 => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const zoom = propsRef.current.phase === 'lobby' ? 1.16 : WORLD_ZOOM;
      return {
        x: (sx - rect.width / 2) / zoom + cameraRef.current.x,
        y: (sy - rect.height / 2) / zoom + cameraRef.current.y
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      const worldPt = toWorldCoords(e);
      mouseWorldRef.current = worldPt;

      // Track hovered Shift-Bot for glowing lock-on cursor reticle
      const cur = propsRef.current;
      if (cur.phase === 'playing' && localPlayerRef.current) {
        let hovered: string | null = null;
        let bestDist = 34;
        for (const p of lastPlayersRef.current) {
          if (p.id === localPlayerId || !p.alive || p.inShaft) continue;
          const d = Math.hypot(p.x - worldPt.x, p.y - worldPt.y);
          if (d < bestDist) {
            bestDist = d;
            hovered = p.id;
          }
        }
        hoveredTargetIdRef.current = hovered;
      } else {
        hoveredTargetIdRef.current = null;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const cur = propsRef.current;
      if (
        cur.phase === 'meeting' ||
        cur.phase === 'ended' ||
        cur.cctvState.active ||
        cur.sabotageMenuOpen ||
        cur.inputBlocked ||
        (Boolean(cur.privateState?.activeTaskNodeId) && !localTaskDismissedRef.current)
      ) {
        return;
      }

      if (emoteWheelOpenRef.current) {
        setEmoteWheelOpen(false);
        return;
      }

      const worldPt = toWorldCoords(e);
      mouseWorldRef.current = worldPt;
      stopSpectating();
      const local = localPlayerRef.current;
      if (!local) return;
      const now = performance.now();

      if (cur.phase === 'lobby') {
        autoTargetRef.current = null;
        tapMoveRef.current = { x: worldPt.x, y: worldPt.y, startedAtMs: now };
        return;
      }

      const priv = cur.privateState;

      // 1) Inside Service Shaft: click any floating linked vent destination arrow to travel!
      if (priv?.inShaftId) {
        const curShaft = cur.arena.shafts.find(s => s.id === priv.inShaftId);
        if (curShaft) {
          for (const linkId of curShaft.linksTo) {
            const dest = cur.arena.shafts.find(s => s.id === linkId);
            if (!dest) continue;
            const angle = Math.atan2(dest.y - curShaft.y, dest.x - curShaft.x);
            const ax = curShaft.x + Math.cos(angle) * 68;
            const ay = curShaft.y + Math.sin(angle) * 68;
            if (Math.hypot(worldPt.x - ax, worldPt.y - ay) <= 46) {
              cur.actions.shaftMove(linkId);
              return;
            }
          }
          if (Math.hypot(worldPt.x - curShaft.x, worldPt.y - curShaft.y) <= 32) {
            cur.actions.shaftToggle();
          }
        }
        return;
      }

      // 2) Tap/Click directly on a living Shift-Bot -> INSTANT TAP-TO-KILL / STUN / ABILITY (or smart-chase into range!)
      if (local.alive && priv) {
        let hitPlayer: RenderedPlayer | null = null;
        let bestP = 36;
        for (const p of lastPlayersRef.current) {
          if (p.id === local.id || !p.alive || p.inShaft) continue;
          const d = Math.hypot(p.x - worldPt.x, p.y - worldPt.y);
          if (d < bestP) {
            bestP = d;
            hitPlayer = p;
          }
        }

        if (hitPlayer) {
          const distToTarget = Math.hypot(hitPlayer.x - local.x, hitPlayer.y - local.y);
          const canKill =
            roleCanTakedown(priv.role) &&
            !(priv.faction === 'antagonist' && hitPlayer.allyForViewer);
          const canStun = priv.role === 'night_guard' && priv.stunShotAvailable;

          if (canKill || canStun) {
            const range = canStun ? POWER_CONSTANTS.STUN_RANGE : POWER_CONSTANTS.TAKEDOWN_RANGE;
            const cdReady = canStun ? true : (priv.takedownCooldownSec ?? 1) <= 0;
            if (distToTarget <= range && cdReady) {
              tapMoveRef.current = null;
              autoTargetRef.current = null;
              cur.actions.q(hitPlayer.id);
              return;
            }
            if (cdReady) {
              tapMoveRef.current = null;
              autoTargetRef.current = { kind: 'kill', targetId: hitPlayer.id, startedAtMs: now };
              return;
            }
          }

          if (
            (priv.role === 'medic' && (priv.primaryCharges ?? 0) > 0) ||
            (priv.role === 'mimic' && priv.primaryCooldownSec <= 0 && priv.primaryActiveSec <= 0) ||
            (priv.role === 'whistleblower' &&
              priv.primaryCooldownSec <= 0 &&
              !priv.leakTaggedIds.includes(hitPlayer.id))
          ) {
            const range =
              priv.role === 'medic'
                ? POWER_CONSTANTS.SHIELD_RANGE
                : priv.role === 'mimic'
                  ? POWER_CONSTANTS.MIMIC_RANGE
                  : POWER_CONSTANTS.LEAK_RANGE;
            if (distToTarget <= range) {
              cur.actions.primary(hitPlayer.id);
            } else {
              autoTargetRef.current = { kind: 'primary', targetId: hitPlayer.id, startedAtMs: now };
            }
            tapMoveRef.current = null;
            return;
          }

          if (
            priv.role === 'detective' &&
            priv.secondaryCooldownSec <= 0 &&
            (priv.secondaryCharges ?? 0) > 0
          ) {
            if (distToTarget <= POWER_CONSTANTS.AUDIT_RANGE) {
              cur.actions.secondary(hitPlayer.id);
            } else {
              autoTargetRef.current = { kind: 'secondary', targetId: hitPlayer.id, startedAtMs: now };
            }
            tapMoveRef.current = null;
            return;
          }
        }
      }

      // 3) Tap/Click directly on a Downed Body -> Report (or walk & report)
      if (
        local.alive &&
        !priv?.night.offer &&
        worldRef.current.sabotage.kind !== 'meltdown' &&
        !worldRef.current.clock?.thirteenthHourSec
      ) {
        for (const body of worldRef.current.bodies) {
          if (Math.hypot(body.x - worldPt.x, body.y - worldPt.y) <= 36) {
            const dist = Math.hypot(body.x - local.x, body.y - local.y);
            tapMoveRef.current = null;
            if (dist <= MEETING_CONSTANTS.REPORT_RANGE) {
              cur.actions.report();
            } else {
              autoTargetRef.current = {
                kind: 'report',
                bodyId: body.id,
                x: body.x,
                y: body.y,
                startedAtMs: now
              };
            }
            return;
          }
        }
      }

      // Tap/Click on a ringing phone -> answer it, or walk over to it
      const phone = local.alive
        ? priv?.night.offer?.phones.find(p => p.state === 'ringing' && Math.hypot(p.x - worldPt.x, p.y - worldPt.y) <= 36)
        : undefined;
      if (phone) {
        const near = Math.hypot(phone.x - local.x, phone.y - local.y) <= OFFER_RULES.PHONE_RADIUS;
        tapMoveRef.current = near ? null : { x: phone.x, y: phone.y, startedAtMs: now };
        if (near) cur.actions.night({ kind: 'phone_answer' });
        return;
      }

      // Tap/Click on evidence -> pick it up (or walk & pick it up)
      if (local.alive) {
        for (const item of worldRef.current.night.evidence) {
          if (Math.hypot(item.x - worldPt.x, item.y - worldPt.y) > 26) continue;
          tapMoveRef.current = null;
          if (evidenceInReach(local, cur.arena, [item])) {
            cur.actions.night({ kind: 'evidence_collect', id: item.id });
          } else {
            autoTargetRef.current = { kind: 'evidence', id: item.id, x: item.x, y: item.y, startedAtMs: now };
          }
          return;
        }
      }

      // 4) Tap/Click directly on Assigned Task Console -> Open (or walk & open)
      if (priv) {
        for (const t of priv.tasks) {
          if (t.completed || !t.nextNodeId) continue;
          const node = cur.arena.taskNodes.find(n => n.id === t.nextNodeId);
          if (!node) continue;
          if (Math.hypot(node.x - worldPt.x, node.y - worldPt.y) <= 36) {
            const dist = Math.hypot(node.x - local.x, node.y - local.y);
            tapMoveRef.current = null;
            if (dist <= POWER_CONSTANTS.TASK_INTERACT_RADIUS) {
              void cur.actions.taskStart(node.id);
            } else {
              autoTargetRef.current = {
                kind: 'task',
                nodeId: node.id,
                x: node.x,
                y: node.y,
                startedAtMs: now
              };
            }
            return;
          }
        }
      }

      // 5) Tap/Click on Active Sabotage Station, Emergency Bell, CCTV Desk, or Vent Grate
      if (local.alive) {
        const sab = worldRef.current.sabotage.kind;
        if (sab === 'power' || sab === 'meltdown') {
          for (const sNode of cur.arena.sabotageNodes) {
            const matches =
              (sab === 'power' && sNode.kind === 'power') ||
              (sab === 'meltdown' && (sNode.kind === 'meltdown_a' || sNode.kind === 'meltdown_b'));
            if (matches && Math.hypot(sNode.x - worldPt.x, sNode.y - worldPt.y) <= 36) {
              const dist = Math.hypot(sNode.x - local.x, sNode.y - local.y);
              if (dist <= SABOTAGE_CONSTANTS.REPAIR_RADIUS) {
                repairingKeyRef.current = true;
                cur.actions.sabotageRepair(true);
              } else {
                tapMoveRef.current = { x: sNode.x, y: sNode.y, startedAtMs: now };
              }
              return;
            }
          }
        }

        if (
          cur.arena.bellPos &&
          !priv?.night.offer &&
          Math.hypot(cur.arena.bellPos.x - worldPt.x, cur.arena.bellPos.y - worldPt.y) <= 36
        ) {
          const dist = Math.hypot(cur.arena.bellPos.x - local.x, cur.arena.bellPos.y - local.y);
          tapMoveRef.current = null;
          if (dist <= MEETING_CONSTANTS.EMERGENCY_RANGE) {
            cur.actions.emergency();
          } else {
            autoTargetRef.current = {
              kind: 'bell',
              x: cur.arena.bellPos.x,
              y: cur.arena.bellPos.y,
              startedAtMs: now
            };
          }
          return;
        }

        if (
          cur.arena.cctvDeskPos &&
          Math.hypot(cur.arena.cctvDeskPos.x - worldPt.x, cur.arena.cctvDeskPos.y - worldPt.y) <= 40
        ) {
          const dist = Math.hypot(cur.arena.cctvDeskPos.x - local.x, cur.arena.cctvDeskPos.y - local.y);
          tapMoveRef.current = null;
          if (dist <= CCTV_CONSTANTS.DESK_INTERACT_RADIUS) {
            cur.onOpenCctvDesk();
          } else {
            autoTargetRef.current = {
              kind: 'cctv',
              x: cur.arena.cctvDeskPos.x,
              y: cur.arena.cctvDeskPos.y,
              startedAtMs: now
            };
          }
          return;
        }

        if (priv && ROLE_SPECS[priv.role].canUseShafts) {
          for (const sh of cur.arena.shafts) {
            if (Math.hypot(sh.x - worldPt.x, sh.y - worldPt.y) <= 34) {
              const dist = Math.hypot(sh.x - local.x, sh.y - local.y);
              tapMoveRef.current = null;
              if (dist <= POWER_CONSTANTS.SHAFT_RANGE) {
                cur.actions.shaftToggle();
              } else {
                autoTargetRef.current = { kind: 'shaft', x: sh.x, y: sh.y, startedAtMs: now };
              }
              return;
            }
          }
        }
      }

      // 6) Fallback: Tap-to-Move smoothly across the floor!
      autoTargetRef.current = null;
      tapMoveRef.current = { x: worldPt.x, y: worldPt.y, startedAtMs: now };
    };

    const onPointerUp = () => {
      if (repairingKeyRef.current) {
        repairingKeyRef.current = false;
        propsRef.current.actions.sabotageRepair(false);
      }
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.clearInterval(inputTimer);
      window.clearInterval(hudPollTimer);
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [localPlayerId, interpolator, renderer, onSendInput, worldRef, fxRef, stopSpectating]);

  const localAlive = privateState?.alive ?? true;

  return (
    <div className={`relative h-full w-full overflow-hidden ${phase === 'lobby' ? 'rounded-xl' : ''}`}>
      <canvas
        ref={canvasRef}
        className={`h-full w-full touch-none cursor-crosshair bg-[#070A12] ${
          phase === 'lobby' ? 'rounded-xl border border-night-border' : ''
        }`}
      />

      {(phase === 'lobby' || phase === 'playing') && !cctvState.active && !activeTaskNodeId && (
        <EmoteWheel
          open={emoteWheelOpen}
          keyCap={keyLabel(bindings.emote)}
          aboveJoystick={touchControlsEnabled}
          clearOfTaskList={phase === 'playing'}
          onToggle={() => setEmoteWheelOpen(prev => !prev)}
          onHover={id => {
            hoveredEmoteRef.current = id;
          }}
          onPick={sendEmote}
        />
      )}

      <MobileTouchControls
        visible={
          touchControlsEnabled &&
          (phase === 'lobby' || phase === 'playing') &&
          !cctvState.active &&
          !activeTaskNodeId &&
          !sabotageMenuOpen
        }
        isPlaying={phase === 'playing'}
        interaction={interactionUi}
        onMoveChange={handleTouchMoveChange}
        onAimChange={handleTouchAimChange}
        onInteractDown={handleTouchInteractDown}
        onInteractUp={handleTouchInteractUp}
      />

      {phase === 'playing' && (
        <div className="ns13-ui contents">
          <TaskListPanel
            arena={arena}
            privateState={privateState}
            taskBarPct={hudState.taskBarPct}
            clock={hudState.clock}
          />

          <ElevatorNotice change={floorNews.banner} />

          {privateState?.night.offer && !cctvState.active && (
            <OfferHud offer={privateState.night.offer} position={minimapPos} alive={localAlive} onAction={actions.night} />
          )}

          <SabotageBanner arena={arena} sabotage={hudState.sabotage} />
          <PunishmentBadge night={localAlive ? (privateState?.night ?? null) : null} />

          {/* Zero-size anchor that drops the map button below the match bar */}
          <div className="absolute top-10 right-0">
            <Minimap
              open={minimapOpen}
              arena={arena}
              playerPos={minimapPos}
              aimAngle={minimapAim}
              cctvCamerasActive={cctvCamerasActive}
              privateState={privateState}
              sabotage={hudState.sabotage}
              clock={hudState.clock}
              floorChange={floorNews.marks}
              onToggle={() => setMinimapOpen(prev => !prev)}
            />
          </div>

          {(localAlive || !touchControlsEnabled) && (
            <IntelFeed intel={privateState?.intel ?? []} touch={touchControlsEnabled} />
          )}

          {!localAlive && (
            <SpectateBar
              name={spectateName}
              keyCap={keyLabel(bindings.spectate)}
              onCycle={cycleSpectate}
              onStop={stopSpectating}
            />
          )}

          {!localAlive && privateState && !activeTaskNodeId && (
            <GhostPanel
              arena={arena}
              privateState={privateState}
              position={minimapPos}
              aboveJoystick={touchControlsEnabled}
              pickerOpen={wordPickerOpen}
              onPickerChange={setWordPickerOpen}
              actions={actions}
            />
          )}

          {nightManager && !cctvState.active && !activeTaskNodeId && (
            <StealthControls
              privateState={privateState}
              lightOff={lightOff}
              sneakLocked={sneakLocked}
              touch={touchControlsEnabled}
              disabled={Boolean(privateState?.inShaftId)}
              onToggleLight={() => setLight(!lightOffRef.current)}
              onToggleSneak={() => lockSneak(!sneakLockedRef.current)}
              actions={actions}
            />
          )}

          <EvidenceHud
            privateState={privateState}
            players={roomPlayers}
            localPlayerId={localPlayerId}
            nearbyId={
              minimapPos ? (evidenceInReach(minimapPos, arena, worldRef.current.night.evidence)?.id ?? null) : null
            }
            actions={actions}
          />

          <AbilityHud
            arena={arena}
            privateState={privateState}
            cctvState={cctvState}
            interaction={interactionUi}
            reportAvailable={reportAvailable}
            qTargetAvailable={qTargetAvailable}
            actions={actions}
            onInteractDown={handleTouchInteractDown}
            onInteractUp={handleTouchInteractUp}
            onToggleSabotageMenu={() => setSabotageMenuOpen(prev => !prev)}
          />

          {!localAlive && (
            <GhostChatPanel messages={chatLog} onSend={actions.sendChat} />
          )}

          <SabotageMenu
            open={sabotageMenuOpen}
            arena={arena}
            cooldownSec={privateState?.sabotageCooldownSec ?? 0}
            activeSabotage={hudState.sabotage.kind}
            onTrigger={actions.sabotageTrigger}
            onClose={() => setSabotageMenuOpen(false)}
          />

          <TaskCompletedToast toast={taskToast} />
          <SecretGoalToast toast={goalToast} />

          {/* Iconic Among Us–style Room-Entry Location Banner */}
          {roomBanner && !activeTaskNodeId && !cctvState.active && (
            <div
              key={roomBanner}
              className="pointer-events-none fixed bottom-12 left-1/2 z-20 -translate-x-1/2 rounded-xl border border-slate-600/50 bg-[#070B14]/80 px-5 py-1.5 font-mono text-xs font-black tracking-[0.22em] text-slate-100 uppercase shadow-2xl backdrop-blur-sm"
            >
              {roomBanner}
            </div>
          )}

          {!cctvState.active && <RadioFeed radio={privateState?.night.radio ?? null} touch={touchControlsEnabled} />}
          {localAlive && !activeTaskNodeId && !cctvState.active && (
            <RadioPanel
              radio={privateState?.night.radio ?? null}
              arena={arena}
              players={roomPlayers}
              localPlayerId={localPlayerId}
              currentRoomName={currentRoomLabel}
              managerOn={nightManager}
              open={radioOpen}
              touch={touchControlsEnabled}
              keyCap={keyLabel(bindings.radio)}
              onOpenChange={setRadioOpen}
              actions={actions}
            />
          )}

          {isHost && !guided && gameMode === 'sandbox' && (
            <SandboxPanel
              arena={arena}
              sandbox={sandbox}
              privateState={privateState}
              sabotage={hudState.sabotage}
              clock={hudState.clock}
              onCommand={actions.sandboxCmd}
            />
          )}

          {localAlive && (privateState?.spawnProtectionSec ?? 0) > 0 && (
            <div className="pointer-events-none fixed top-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-sky-400/60 bg-sky-950/90 px-3.5 py-1 font-mono text-[11px] font-black tracking-wider text-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.35)]">
              <Shield className="h-3.5 w-3.5 text-sky-300" />
              SPAWN PROTECTION · {Math.ceil(privateState?.spawnProtectionSec ?? 0)}s
            </div>
          )}
        </div>
      )}

      {phase === 'playing' && (
        <TaskModal
          task={activeTask?.pair ? null : activeTask}
          nodeId={activeTaskNodeId}
          onComplete={handleTaskComplete}
          onCancel={handleTaskCancel}
          onFail={handleTaskFail}
        />
      )}

      {phase === 'playing' && (
        <PairJobPanel job={privateState?.night.pairJob ?? null} onLeave={handleTaskCancel} />
      )}

      {guided && (
        <GuidedShift
          arena={arena}
          phase={phase}
          position={minimapPos}
          privateState={privateState}
          meeting={meetingView}
          touch={touchControlsEnabled}
          actions={actions}
          onLeave={onLeaveRoom}
        />
      )}

      <CctvHud
        cameras={arena.cctvCameras}
        cctvState={cctvState}
        onSwitchCamera={onSwitchCctvCamera}
        onClose={onCloseCctv}
      />

      {phase === 'meeting' && meetingView && (
        <MeetingModal
          view={meetingView}
          tip={guided ? GUIDED_VOTE_TIP : null}
          arena={arena}
          roomPlayers={roomPlayers}
          localPlayerId={localPlayerId}
          localAlive={localAlive}
          currentRoomName={currentRoomLabel}
          chatLog={chatLog}
          carriedEvidence={privateState?.night.carried ?? []}
          onPresentEvidence={id => actions.night({ kind: 'evidence_present', id })}
          onVote={actions.vote}
          onSendChat={actions.sendChat}
        />
      )}

      <RoleRevealOverlay
        rolePacket={rolePacket}
        players={roomPlayers}
        localPlayerId={localPlayerId}
        visible={phase === 'playing' && roleRevealOpen}
        theOffer={gameMode === 'offer'}
        onDismiss={onDismissRoleReveal}
      />

      <EliminatedCutscene
        data={phase === 'playing' ? eliminatedCutscene : null}
        onDismiss={onDismissEliminatedCutscene}
      />

      {phase === 'ended' && (
        <EndScreen
          outcome={outcome}
          localPlayerId={localPlayerId}
          isHost={isHost}
          onReturnToLobby={onReturnToLobby}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      {glitchActive && (
        <div className="ns13-glitch-overlay pointer-events-none fixed inset-0 z-50" />
      )}

      {!touchControlsEnabled && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-[#0B0F19]/80 px-2.5 py-1 font-mono text-[10.5px] text-slate-400">
          {moveKeysLabel(bindings)} or Tap: Move · {keyLabel(bindings.emote)}: Emote
          {phase === 'playing' &&
            (localAlive
              ? gameMode === 'offer'
                ? ` · Tap Object / ${keyLabel(bindings.interact)}: Interact · ${keyLabel(bindings.sneak)}: Sneak · ${keyLabel(bindings.light)}: Light · ${keyLabel(bindings.map)}: Map`
                : ` · Tap Target / ${keyLabel(bindings.takedown)}: Kill · Tap Object / ${keyLabel(bindings.interact)}: Interact · ${keyLabel(bindings.report)}: Report · ${[bindings.primary, bindings.secondary, bindings.shaft].map(keyLabel).join('/')}: Powers · ${keyLabel(bindings.sabotage)}: Sabotage · ${keyLabel(bindings.map)}: Map`
              : ` · ${keyLabel(bindings.interact)}: Tasks · ${[bindings.haunt, bindings.knock, bindings.write].map(keyLabel).join('/')}: Haunt · ${keyLabel(bindings.spectate)}: Spectate · ${keyLabel(bindings.map)}: Map`)}
        </div>
      )}
    </div>
  );
}
