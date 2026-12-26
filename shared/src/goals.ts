/** Contracts for secret goals: a private side objective that makes innocent players act strangely. */

export type SecretGoalKind =
  | 'alone_with'
  | 'visit_room'
  | 'stand_still'
  | 'follow'
  | 'crowd'
  | 'lights_out'
  | 'last_to_leave';

/** Only ever sent to the player who has the goal, until the match is over. */
export interface SecretGoalView {
  kind: SecretGoalKind;
  /** One short sentence, such as "Be alone with Navy for 10 seconds." */
  text: string;
  progress: number;
  target: number;
  unit: 'sec' | 'times';
  done: boolean;
}

/** Sent in the match outcome, when secrets no longer matter. */
export interface SecretGoalRecap {
  playerId: string;
  text: string;
  done: boolean;
}
