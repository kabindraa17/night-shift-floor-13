import { useCallback, useEffect, useState } from 'react';
import { NIGHT_CONSTANTS, SHIFT_BOT_MAP, type ArenaBlueprint, type ChatMessage, type EvidenceItemView, type MeetingView, type PlayerPublicState, type PunishmentKind } from '@ns13/shared';
import { Bell, CheckCircle2, DoorClosed, Megaphone, SkipForward } from 'lucide-react';
import { sound } from '../audio/SoundEngine';
import { useSettings } from '../settings/settings';
import { BotAvatar } from './BotAvatar';
import { ChatPanel } from './ChatPanel';
import { EjectionCutscene } from './EjectionCutscene';
import { MeetingEvidence } from './MeetingEvidence';
import { CallLog } from './OfferHud';
import { PunishmentPicker } from './PunishmentPicker';
import { PunishmentReveal } from './PunishmentReveal';

interface MeetingModalProps {
  view: MeetingView;
  arena: ArenaBlueprint;
  roomPlayers: PlayerPublicState[];
  localPlayerId: string;
  localAlive: boolean;
  currentRoomName: string;
  chatLog: ChatMessage[];
  carriedEvidence: EvidenceItemView[];
  onPresentEvidence: (id: string) => void;
  onVote: (targetId: string, punishment?: PunishmentKind) => void;
  onSendChat: (text: string, quick?: boolean) => void;
  /** A line of help shown above the meeting, for the guided shift. */
  tip: string | null;
}

export function MeetingModal({
  view,
  arena,
  roomPlayers,
  localPlayerId,
  localAlive,
  currentRoomName,
  chatLog,
  carriedEvidence,
  onPresentEvidence,
  onVote,
  onSendChat,
  tip
}: MeetingModalProps) {
  const { colorNames } = useSettings();
  const [splashMeetingId, setSplashMeetingId] = useState<number | null>(view.id);

  useEffect(() => {
    setSplashMeetingId(view.id);
    const t = window.setTimeout(() => setSplashMeetingId(null), 1600);
    return () => window.clearTimeout(t);
  }, [view.id]);

  const pct =
    view.stageDurationSec > 0
      ? Math.max(0, Math.min(100, (view.stageRemainingSec / view.stageDurationSec) * 100))
      : 0;

  const [pendingTargetId, setPendingTargetId] = useState<string | null>(null);
  const cancelPending = useCallback(() => setPendingTargetId(null), []);
  const pendingTarget =
    view.stage === 'voting' && view.canVote
      ? (view.seats.find(s => s.playerId === pendingTargetId && s.alive) ?? null)
      : null;
  // With too few players left, every punishment is an ejection
  const choosesPunishment =
    view.altPunishments && view.seats.filter(s => s.alive).length >= NIGHT_CONSTANTS.PUNISH_MIN_LIVING;

  const elevator = view.offer;
  const lastElevator = view.kind === 'last_elevator';
  const mustStay = elevator?.mustStay ?? 0;
  const elevatorTitle = lastElevator ? 'The last elevator' : 'Elevator stop';

  const handleVote = (targetId: string, punishment?: PunishmentKind) => {
    if (targetId !== 'skip' && choosesPunishment && !punishment) {
      setPendingTargetId(targetId);
      return;
    }
    setPendingTargetId(null);
    sound.play('vote');
    onVote(targetId, punishment);
  };

  // Dramatic 1.6s Among Us–style Meeting / Body Reported Splash Banner
  if (splashMeetingId === view.id && view.stage === 'discussion' && !elevator) {
    const isReport = view.kind === 'report';
    const callerSeat = view.seats.find(s => s.playerId === view.callerId);
    return (
      <div
        onClick={() => setSplashMeetingId(null)}
        className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#050810]/94 p-6 backdrop-blur-md"
      >
        <div
          className={`w-full max-w-2xl rounded-3xl border-4 p-8 text-center shadow-[0_0_80px_rgba(244,63,94,0.45)] ${
            isReport
              ? 'border-rose-500 bg-gradient-to-b from-rose-950/95 to-[#120810]'
              : 'border-amber-400 bg-gradient-to-b from-amber-950/95 to-[#141008]'
          }`}
        >
          <div className="mb-4 flex justify-center">
            {isReport && view.reportedVictimBotId ? (
              <BotAvatar botId={view.reportedVictimBotId} size={104} dead />
            ) : callerSeat ? (
              <BotAvatar botId={callerSeat.botId} size={96} />
            ) : (
              <Bell className="h-16 w-16 animate-bounce text-amber-300" />
            )}
          </div>
          <h2
            className={`font-mono text-3xl font-black tracking-[0.12em] uppercase sm:text-5xl ${
              isReport ? 'text-rose-300' : 'text-amber-200'
            }`}
          >
            {isReport ? 'DEAD BODY REPORTED!' : 'EMERGENCY MEETING!'}
          </h2>
          <p className="mt-3 font-mono text-sm font-bold text-slate-200">
            {isReport
              ? `${view.reportedVictimName ?? 'A Shift-Bot'} was found offline — reported by ${view.callerName}`
              : `Emergency button triggered by ${view.callerName}`}
          </p>
        </div>
      </div>
    );
  }

  if (elevator && !elevator.attending && localAlive && view.stage !== 'reveal') {
    return (
      <div className="ns13-ui fixed inset-0 z-40 flex items-center justify-center bg-[#050810]/92 p-4 backdrop-blur-md">
        <div className="w-full max-w-md rounded-2xl border border-night-border bg-night-panel p-6 text-center shadow-2xl" role="status">
          <DoorClosed className="mx-auto h-12 w-12 text-amber-300" />
          <h2 className="mt-3 text-lg font-bold text-white">
            {lastElevator ? 'You missed the last elevator' : 'You missed the elevator'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">
            {lastElevator
              ? 'It is too full, and the people in it are choosing who stays behind.'
              : `${elevator.attendeeIds.length} people are talking without you. They can vote for you.`}
          </p>
          <p className="mt-3 font-mono text-xs text-slate-400">
            {view.stage === 'discussion' ? 'Talking' : 'Voting'}: {Math.ceil(view.stageRemainingSec)}s
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="ns13-ui fixed inset-0 z-40 flex items-center justify-center bg-[#050810]/90 p-3 backdrop-blur-md">
      <div className="flex h-full max-h-[760px] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-night-border bg-night-panel shadow-2xl">
        {tip && (
          <p className="border-b border-emerald-500/40 bg-emerald-950/70 px-4 py-2 text-xs text-emerald-100 [@media(max-height:500px)]:py-1">
            {tip}
          </p>
        )}
        {/* Meeting Header */}
        <div className="border-b border-night-border bg-night-panel-2 px-4 py-3 [@media(max-height:500px)]:py-1.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {view.kind === 'report' && view.reportedVictimBotId ? (
                <BotAvatar botId={view.reportedVictimBotId} size={42} dead />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
                  {elevator ? <DoorClosed className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
                </div>
              )}
              <div>
                <h2 className="font-mono text-sm font-black tracking-wider text-white uppercase">
                  {view.kind === 'report'
                    ? `DOWNED BOT REPORTED: ${view.reportedVictimName ?? 'UNKNOWN'}`
                    : elevator
                      ? elevatorTitle
                      : 'EMERGENCY FLOOR 13 MEETING'}
                </h2>
                <p className="font-mono text-[11px] text-slate-400">
                  {elevator ? (
                    lastElevator ? (
                      <b className="text-rose-300">
                        {elevator.seats} seats. {mustStay} of you must stay behind.
                      </b>
                    ) : (
                      `${elevator.seats} seats at 6 AM so far`
                    )
                  ) : (
                    <>
                      Called by <span className="font-bold text-cyan-300">{view.callerName}</span>
                    </>
                  )}
                  {view.anonymousVoting ? ' · Anonymous Ballots' : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-black uppercase ${
                  view.stage === 'discussion'
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : view.stage === 'voting'
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                }`}
              >
                {view.stage} · {Math.ceil(view.stageRemainingSec)}s
              </span>
            </div>
          </div>

          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all duration-200 ${
                view.stage === 'discussion'
                  ? 'bg-amber-400'
                  : view.stage === 'voting'
                    ? 'bg-cyan-400'
                    : 'bg-rose-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Body */}
        {view.stage === 'reveal' && view.result && view.result.punishedNames.length > 0 ? (
          <PunishmentReveal
            result={view.result}
            seats={view.seats}
            anonymousVoting={view.anonymousVoting}
            remainingSec={view.stageRemainingSec}
          />
        ) : view.stage === 'reveal' && view.result ? (
          <EjectionCutscene
            result={view.result}
            seats={view.seats}
            anonymousVoting={view.anonymousVoting}
            remainingSec={view.stageRemainingSec}
          />
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:grid-cols-[1fr_340px] [@media(max-height:500px)]:grid-cols-[1fr_300px]!">
            {/* 12-Seat Grid (2x6 mobile / 4x3 desktop) */}
            <div className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {view.seats.map(seat => {
                  const isMe = seat.playerId === localPlayerId;
                  const votedForThis = view.myVote === seat.playerId;
                  const absent = Boolean(elevator && seat.alive && !elevator.attendeeIds.includes(seat.playerId));
                  const marks = elevator?.marks.find(m => m.playerId === seat.playerId)?.count ?? 0;
                  return (
                    <div
                      key={seat.playerId}
                      className={`relative flex flex-col justify-between rounded-xl border p-2.5 transition ${
                        !seat.alive
                          ? 'border-slate-800 bg-slate-950/60 opacity-60'
                          : votedForThis
                            ? 'border-rose-400 bg-rose-500/15'
                            : isMe
                              ? 'border-cyan-400/50 bg-cyan-500/10'
                              : 'border-night-border bg-night-bg/85'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <BotAvatar botId={seat.botId} size={40} dead={!seat.alive} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-xs font-bold text-slate-100">
                              {seat.name}
                            </span>
                            {seat.isCaller && (
                              <Megaphone className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            )}
                          </div>
                          {colorNames && (
                            <div className="text-[10px] text-slate-400">{SHIFT_BOT_MAP[seat.botId].colorName}</div>
                          )}
                          <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px]">
                            {!seat.alive ? (
                              <span className="text-rose-400">OFFLINE</span>
                            ) : absent ? (
                              <span className="text-amber-300">NOT HERE</span>
                            ) : seat.hasVoted ? (
                              <span className="inline-flex items-center gap-0.5 text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                VOTED
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                {seat.connected ? 'ACTIVE' : 'DC'}
                              </span>
                            )}
                          </div>
                          {marks > 0 && (
                            <div className="text-[10px] font-bold text-rose-300">
                              {marks} against at 6 AM
                            </div>
                          )}
                        </div>
                      </div>

                      {view.stage === 'voting' && seat.alive && !(lastElevator && absent) && (
                        <button
                          type="button"
                          disabled={!view.canVote}
                          aria-label={`${votedForThis ? 'Voted' : 'Vote'} for ${seat.name}`}
                          onClick={() => handleVote(seat.playerId)}
                          className={`mt-2 w-full rounded-lg border py-1 font-mono text-[11px] font-extrabold uppercase transition ${
                            votedForThis
                              ? 'border-rose-400 bg-rose-500/30 text-rose-100'
                              : 'border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/25 disabled:opacity-40'
                          }`}
                        >
                          {votedForThis ? 'VOTED' : 'VOTE'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {elevator && <CallLog entries={elevator.callLog} />}

              <MeetingEvidence
                presented={view.evidence}
                carried={carriedEvidence}
                canPresent={localAlive}
                onPresent={onPresentEvidence}
              />

              <PunishmentPicker view={view} target={pendingTarget} onChoose={handleVote} onCancel={cancelPending} />

              {/* Skip Vote Bar */}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-xl border border-night-border bg-night-bg/85 px-3 py-2.5">
                <span className="font-mono text-xs text-slate-400">
                  {!localAlive
                    ? 'You are a Ghost — observe or use Ghost Comms.'
                    : view.stage === 'discussion'
                      ? `Discussion in progress — voting unlocks in ${Math.ceil(view.stageRemainingSec)}s.`
                      : view.myVote
                        ? 'Your ballot is locked in. Waiting for remaining crew...'
                        : elevator
                          ? lastElevator
                            ? 'Name someone to leave behind. Those with the most votes stay.'
                            : 'Name someone, or skip. They start the 6 AM vote with one vote against them.'
                        : choosesPunishment
                          ? 'Vote for a Shift-Bot and choose the punishment, or Skip Vote.'
                          : 'Select a Shift-Bot to eject, or Skip Vote.'}
                </span>

                {!lastElevator && <button
                  type="button"
                  disabled={!view.canVote}
                  onClick={() => handleVote('skip')}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-mono text-xs font-black uppercase transition ${
                    view.myVote === 'skip'
                      ? 'border-amber-400 bg-amber-500/30 text-amber-100'
                      : 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 disabled:opacity-40'
                  }`}
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  {view.myVote === 'skip' ? 'SKIPPED' : 'SKIP VOTE'}
                </button>}
              </div>
            </div>

            {/* Live Chat + Quick Callouts */}
            <div className="min-h-[220px] lg:min-h-0">
              <ChatPanel
                messages={chatLog}
                localAlive={localAlive}
                canSend={!elevator || elevator.attending || !localAlive}
                showQuickCallouts={localAlive}
                currentRoomName={currentRoomName}
                arena={arena}
                players={roomPlayers}
                onSend={onSendChat}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
