/** Clothes, each drawn by one entry in outfits.ts. */
export type OutfitKind =
  | 'scrubs'
  | 'hoodie'
  | 'work_jacket'
  | 'uniform'
  | 'blazer'
  | 'overalls'
  | 'dress'
  | 'coveralls'
  | 'bellhop'
  | 'puffer'
  | 'chef_jacket'
  | 'fire_coat'
  | 'tabard'
  | 'raincoat'
  | 'cardigan'
  | 'apron_dress';

export type HairKind =
  | 'bun'
  | 'short'
  | 'braid'
  | 'bob'
  | 'curly'
  | 'afro'
  | 'balding'
  | 'ponytail'
  | 'long'
  | 'swept'
  | 'locs'
  | 'pixie';

export type HeadwearKind =
  | 'none'
  | 'headphones'
  | 'hard_hat'
  | 'peaked_cap'
  | 'bucket_hat'
  | 'pillbox'
  | 'bike_helmet'
  | 'toque'
  | 'fire_helmet'
  | 'headscarf'
  | 'hood'
  | 'beanie'
  | 'headset';

/** What someone carries in the left hand. The right hand holds their torch. */
export type PropKind =
  | 'clipboard'
  | 'laptop'
  | 'cable'
  | 'radio'
  | 'coffee'
  | 'watering_can'
  | 'microphone'
  | 'wrench'
  | 'suitcase'
  | 'squeegee'
  | 'parcel'
  | 'ladle'
  | 'extinguisher'
  | 'mop'
  | 'lantern'
  | 'files'
  | 'toolbox'
  | 'towels';

export type FaceExtra = 'glasses' | 'beard' | 'moustache' | 'stubble';

export interface PersonLook {
  outfit: OutfitKind;
  hair: HairKind;
  hairColor: string;
  skin: string;
  headwear: HeadwearKind;
  headwearColor: string;
  prop: PropKind;
  face: readonly FaceExtra[];
  /** Body height against the average, about 0.9 to 1.07. The head keeps its size. */
  height: number;
  /** Half the shoulder width in world pixels. */
  shoulders: number;
  /** Extra half width at the waist, for heavier builds. */
  belly: number;
  legs: string;
  shoes: string;
  /** Trim, buttons and other small touches. */
  accent: string;
  /** Shirt under a jacket, bib or apron. */
  under: string;
}

export type Mood = 'calm' | 'menace' | 'shock' | 'pain' | 'out';

/** How all of a person's colors are shifted at once. */
export type TintKind = 'none' | 'ghost' | 'flash' | 'shadow' | 'chalk' | 'gap';

/** A point on a body: to its own right, forward, and up from the floor. */
export type BodyPoint = readonly [side: number, forward: number, height: number];

export interface PersonPose {
  /** Where they face, in screen radians: 0 is right, PI / 2 is towards the viewer. */
  angle: number;
  /** Walk cycle in radians, or null when standing. */
  walk: number | null;
  /** Up and down movement of the chest, -1 to 1. */
  breath: number;
  mood: Mood;
  blink: boolean;
  leftHand: BodyPoint;
  rightHand: BodyPoint;
  /** Feet of someone who is not simply standing or walking. */
  feet?: { left: BodyPoint; right: BodyPoint };
  torch: boolean;
  prop: boolean;
  headwear: boolean;
  /** Ghosts trail off into mist below the waist. */
  mistPhase: number | null;
}
