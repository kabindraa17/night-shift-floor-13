import { carryHand } from './props';
import type { Rig } from './rig';
import type { BodyPoint, PersonPose } from './types';

/** Standing or walking, torch in the right hand and the job prop in the left. */
export function uprightPose(rig: Rig, angle: number, walk: number | null, breath: number): PersonPose {
  const swing = walk === null ? 0 : Math.sin(walk);
  return {
    angle,
    walk,
    breath,
    mood: 'calm',
    blink: false,
    leftHand: carryHand(rig, rig.look.prop, swing),
    rightHand: [rig.look.shoulders * 0.72, 9.4, rig.hipH + 4.4 + breath * 0.3],
    torch: true,
    prop: true,
    headwear: true,
    mistPhase: null
  };
}

/** Both hands up at something in front of them, tapping when `tap` moves. */
export function workingHands(rig: Rig, tap: number): Pick<PersonPose, 'leftHand' | 'rightHand' | 'torch' | 'prop'> {
  const h = rig.hipH + 6.4;
  return { leftHand: [-3.6, 10.6, h + tap], rightHand: [3.6, 10.6, h - tap], torch: false, prop: false };
}

/** Hand out at `angle` around the body, for a swing that sweeps past the way they face. */
export function reachTo(rig: Rig, pose: PersonPose, angle: number, reach: number, height: number): BodyPoint {
  const turn = angle - pose.angle;
  return [Math.sin(turn) * reach, Math.cos(turn) * reach, rig.hipH + height];
}

/** Arms and legs loose, for someone lying on the floor. */
export function sprawledPose(rig: Rig): PersonPose {
  const out = rig.look.shoulders;
  return {
    angle: Math.PI / 2,
    walk: null,
    breath: 0,
    mood: 'out',
    blink: false,
    leftHand: [-(out + 7), 0, rig.shoulderH + 5],
    rightHand: [out + 6.4, 0, rig.hipH + 1],
    feet: { left: [-(out * 0.9), 0, 0.6], right: [out * 0.42, 0, 4] },
    torch: false,
    prop: false,
    // Hats roll away, but a hood is part of the coat
    headwear: rig.look.headwear === 'hood',
    mistPhase: null
  };
}
