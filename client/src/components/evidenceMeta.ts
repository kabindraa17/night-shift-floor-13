import type { EvidenceKind } from '@ns13/shared';
import { Camera, Footprints, IdCard, type LucideIcon } from 'lucide-react';

export const EVIDENCE_META: Record<EvidenceKind, { Icon: LucideIcon; label: string; forgeHint: string }> = {
  badge_log: { Icon: IdCard, label: 'Badge log', forgeHint: 'Lists them entering a room' },
  cctv_still: { Icon: Camera, label: 'Camera still', forgeHint: 'Shows their color on camera' },
  footprint_cast: { Icon: Footprints, label: 'Footprints', forgeHint: 'Matches them or one other' }
};
export const EVIDENCE_KINDS = Object.keys(EVIDENCE_META) as EvidenceKind[];
