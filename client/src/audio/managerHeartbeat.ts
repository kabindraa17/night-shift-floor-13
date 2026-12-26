import { heartbeatMs } from '../engine/art/nightManager';
import { sound } from './SoundEngine';

const RANGE = 560;

/** Heartbeat that gets faster and louder as the Night Manager comes closer. */
export class ManagerHeartbeat {
  private lastBeatMs = 0;

  update(dread: number, nowMs: number): void {
    if (dread <= 0 || nowMs - this.lastBeatMs < heartbeatMs(dread)) return;
    this.lastBeatMs = nowMs;
    sound.playSpatial('manager_beat', 0, (1 - dread) * RANGE, RANGE);
  }
}
