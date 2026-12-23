import { useEffect, useRef } from 'react';
import type {
  MatchOutcome,
  MeetingView,
  PlayerPrivateState,
  RoomPhase,
  SabotageKind
} from '@ns13/shared';
import { sound } from './SoundEngine';

interface UseGameAudioParams {
  phase: RoomPhase;
  powerOutage: boolean;
  sabotageKind: SabotageKind | null;
  meetingView: MeetingView | null;
  outcome: MatchOutcome | null;
  privateState: PlayerPrivateState | null;
  localPlayerId: string;
}

export function useGameAudio({
  phase,
  powerOutage,
  sabotageKind,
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

  // Ambient AC hum while playing
  useEffect(() => {
    if (phase === 'playing') {
      sound.startLoop('ac_hum');
    } else {
      sound.stopLoop('ac_hum');
    }
    return () => {
      sound.stopLoop('ac_hum');
    };
  }, [phase]);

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

  // Meeting chime & ejection whoosh
  useEffect(() => {
    if (!meetingView) {
      prevMeetingIdRef.current = null;
      prevRevealKeyRef.current = null;
      return;
    }
    if (meetingView.id !== prevMeetingIdRef.current) {
      prevMeetingIdRef.current = meetingView.id;
      sound.play('meeting_chime');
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
