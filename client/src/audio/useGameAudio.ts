import { useEffect, useRef } from 'react';
import type {
  ArenaTheme,
  MatchOutcome,
  MeetingView,
  PlayerPrivateState,
  RoomPhase,
  SabotageKind,
  ShiftClockView
} from '@ns13/shared';
import { sound } from './SoundEngine';

interface UseGameAudioParams {
  theme: ArenaTheme;
  phase: RoomPhase;
  powerOutage: boolean;
  sabotageKind: SabotageKind | null;
  clock: ShiftClockView | null;
  meetingView: MeetingView | null;
  outcome: MatchOutcome | null;
  privateState: PlayerPrivateState | null;
  localPlayerId: string;
}

export function useGameAudio({
  theme,
  phase,
  powerOutage,
  sabotageKind,
  clock,
  meetingView,
  outcome,
  privateState,
  localPlayerId
}: UseGameAudioParams): void {
  const prevPowerRef = useRef(powerOutage);
  const prevSabotageRef = useRef<SabotageKind | null>(sabotageKind);
  const prevMeetingIdRef = useRef<number | null>(null);
  const prevRevealKeyRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<RoomPhase>(phase);
  const prevRealStepsRef = useRef<number | null>(null);
  const lastVoteTickRef = useRef<number | null>(null);

  // Each map's own room tone while playing
  useEffect(() => {
    if (phase === 'playing') {
      sound.startLoop('ac_hum', theme);
    } else {
      sound.stopLoop('ac_hum');
    }
    return () => {
      sound.stopLoop('ac_hum');
    };
  }, [phase, theme]);

  // Power outage drop / restore
  useEffect(() => {
    if (phase === 'playing' && powerOutage !== prevPowerRef.current) {
      sound.play(powerOutage ? 'blackout_drop' : 'power_restore');
    }
    prevPowerRef.current = powerOutage;
  }, [phase, powerOutage]);

  // Meltdown klaxon loop & Lockdown slam
  useEffect(() => {
    if (phase === 'playing' && sabotageKind === 'meltdown') {
      sound.startLoop('klaxon');
    } else {
      sound.stopLoop('klaxon');
    }
    if (phase === 'playing' && sabotageKind === 'lockdown' && prevSabotageRef.current !== 'lockdown') {
      sound.play('lockdown_slam');
    }
    prevSabotageRef.current = sabotageKind;
    return () => {
      sound.stopLoop('klaxon');
    };
  }, [phase, sabotageKind]);

  // Shift Clock: a chime on each new hour, bells for The 13th Hour, slams for its doors
  const hour = clock?.hour ?? null;
  const eventActive = (clock?.thirteenthHourSec ?? 0) > 0;
  const sealedRoomId = clock?.sealedRoomId ?? null;
  const prevHourRef = useRef<number | null>(hour);
  useEffect(() => {
    if (phase === 'playing' && eventActive) sound.play('thirteenth_hour');
  }, [phase, eventActive]);
  useEffect(() => {
    const prev = prevHourRef.current;
    prevHourRef.current = hour;
    if (phase === 'playing' && prev !== null && hour !== null && hour > prev && !eventActive) {
      sound.play('hour_chime');
    }
  }, [phase, hour, eventActive]);
  useEffect(() => {
    if (phase === 'playing' && sealedRoomId !== null) sound.play('lockdown_slam');
  }, [phase, sealedRoomId]);

  // Blackout tension heartbeat for living non-night-vision players walking in the dark
  const hasNightVision =
    privateState?.faction === 'antagonist' || privateState?.role === 'rogue_agent';
  const localAlive = privateState?.alive ?? true;
  useEffect(() => {
    if (phase === 'playing' && powerOutage && localAlive && !hasNightVision) {
      sound.startLoop('heartbeat');
    } else {
      sound.stopLoop('heartbeat');
    }
    return () => {
      sound.stopLoop('heartbeat');
    };
  }, [phase, powerOutage, localAlive, hasNightVision]);

  // Meeting chime, final-5s voting countdown ticks & ejection whoosh
  useEffect(() => {
    if (!meetingView) {
      prevMeetingIdRef.current = null;
      prevRevealKeyRef.current = null;
      lastVoteTickRef.current = null;
      return;
    }
    if (meetingView.id !== prevMeetingIdRef.current) {
      prevMeetingIdRef.current = meetingView.id;
      lastVoteTickRef.current = null;
      sound.play('meeting_chime');
    }
    if (meetingView.stage === 'voting') {
      const secLeft = Math.ceil(meetingView.stageRemainingSec);
      if (secLeft >= 1 && secLeft <= 5 && secLeft !== lastVoteTickRef.current) {
        lastVoteTickRef.current = secLeft;
        sound.play(secLeft <= 2 ? 'vote_tick_urgent' : 'vote_tick');
      }
    } else {
      lastVoteTickRef.current = null;
    }
    if (meetingView.stage === 'reveal' && meetingView.result?.ejectedId) {
      const key = `${meetingView.id}:reveal`;
      if (prevRevealKeyRef.current !== key) {
        prevRevealKeyRef.current = key;
        sound.play('eject_whoosh');
      }
    }
  }, [meetingView]);

  // Match ended victory / defeat
  useEffect(() => {
    if (phase === 'ended' && prevPhaseRef.current !== 'ended' && outcome) {
      const won = outcome.winnerIds.includes(localPlayerId);
      sound.play(won ? 'victory' : 'defeat');
    }
    prevPhaseRef.current = phase;
  }, [phase, outcome, localPlayerId]);

  // Real task step completion chime
  useEffect(() => {
    if (!privateState || phase !== 'playing') {
      prevRealStepsRef.current = null;
      return;
    }
    const realSteps = privateState.tasks.reduce(
      (acc, t) => acc + (t.fake ? 0 : t.stepIndex),
      0
    );
    if (prevRealStepsRef.current !== null && realSteps > prevRealStepsRef.current) {
      sound.play('task_complete');
    }
    prevRealStepsRef.current = realSteps;
  }, [privateState, phase]);
}
