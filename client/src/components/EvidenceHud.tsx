import { useCallback, useState } from 'react';
import { NIGHT_CONSTANTS, type PlayerPrivateState, type PlayerPublicState } from '@ns13/shared';
import { Fingerprint, PenLine, Trash2 } from 'lucide-react';
import type { GameActions } from '../net/gameActions';
import { EvidenceForgePicker } from './EvidenceForgePicker';
import { EVIDENCE_META } from './evidenceMeta';

interface EvidenceHudProps {
  privateState: PlayerPrivateState | null;
  players: PlayerPublicState[];
  localPlayerId: string;
  /** Floor evidence in reach, for destroying it. */
  nearbyId: string | null;
  actions: GameActions;
}

const TAMPER_BTN =
  'inline-flex min-h-9 flex-1 touch-manipulation items-center justify-center gap-1 rounded-lg border border-rose-400/50 bg-rose-950/70 px-2 text-[10.5px] font-bold text-rose-100 transition hover:bg-rose-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40';

export function EvidenceHud({ privateState, players, localPlayerId, nearbyId, actions }: EvidenceHudProps) {
  const [open, setOpen] = useState(false);
  const [forging, setForging] = useState(false);
  const closePicker = useCallback(() => setForging(false), []);

  if (!privateState?.alive) return null;
  const { carried, forgeLeft, destroyLeft, suspended } = privateState.night;
  const canTamper = forgeLeft > 0 || destroyLeft > 0;
  if (carried.length === 0 && !canTamper) return null;
  const full = carried.length >= NIGHT_CONSTANTS.EVIDENCE_CARRY_MAX;

  return (
    <>
      <div className="pointer-events-none absolute top-28 right-3 z-20 flex w-60 flex-col items-end gap-1.5 font-mono">
        <button
          type="button"
          aria-expanded={open}
          onClick={e => {
            e.currentTarget.blur();
            setOpen(prev => !prev);
          }}
          className="pointer-events-auto inline-flex min-h-9 touch-manipulation items-center gap-1.5 rounded-xl border-2 border-amber-400/50 bg-[#0B101D]/92 px-3 py-1.5 text-[11px] font-black text-amber-100 shadow-xl transition hover:border-amber-300"
        >
          <Fingerprint className="h-3.5 w-3.5" />
          Evidence {carried.length}/{NIGHT_CONSTANTS.EVIDENCE_CARRY_MAX}
        </button>

        {open && (
          <div className="pointer-events-auto max-h-[45vh] w-full overflow-y-auto rounded-xl border border-night-border bg-[#0B0F19]/94 p-2 shadow-2xl">
            {carried.length === 0 && <p className="px-1 pb-1 text-[10.5px] text-slate-400">You carry no evidence.</p>}
            <ul className="space-y-1.5">
              {carried.map(item => {
                const { Icon } = EVIDENCE_META[item.kind];
                return (
                  <li key={item.id} className="rounded-lg border border-slate-700 bg-slate-900/80 p-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-100">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      {item.forgedByMe && <span className="text-[9.5px] font-black text-rose-300">FORGED</span>}
                      {destroyLeft > 0 && (
                        <button
                          type="button"
                          disabled={suspended}
                          aria-label={`Destroy ${item.title}`}
                          title="Destroy"
                          onClick={() => actions.night({ kind: 'evidence_destroy', id: item.id })}
                          className="-my-1 touch-manipulation rounded p-2 text-rose-300 hover:text-rose-100 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-slate-300">{item.detail}</p>
                  </li>
                );
              })}
            </ul>
            {carried.length > 0 && (
              <p className="px-1 pt-1.5 text-[10px] text-slate-400">Show evidence in the next meeting.</p>
            )}
            {canTamper && (
              <div className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  disabled={forgeLeft <= 0 || full || suspended}
                  title={full ? 'Your hands are full' : 'Make fake evidence'}
                  onClick={() => setForging(true)}
                  className={TAMPER_BTN}
                >
                  <PenLine className="h-3.5 w-3.5" />
                  Forge ({forgeLeft})
                </button>
                <button
                  type="button"
                  disabled={destroyLeft <= 0 || nearbyId === null || suspended}
                  title={nearbyId ? 'Destroy the evidence next to you' : 'No evidence in reach'}
                  onClick={() => {
                    if (nearbyId) actions.night({ kind: 'evidence_destroy', id: nearbyId });
                  }}
                  className={TAMPER_BTN}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Destroy ({destroyLeft})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {forging && forgeLeft > 0 && (
        <EvidenceForgePicker
          players={players}
          localPlayerId={localPlayerId}
          allyIds={privateState.fellowAntagonistIds}
          onForge={(evidence, targetId) => actions.night({ kind: 'evidence_forge', evidence, targetId })}
          onClose={closePicker}
        />
      )}
    </>
  );
}
