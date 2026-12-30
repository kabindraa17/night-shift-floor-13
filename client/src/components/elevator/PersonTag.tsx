import { Bot, Check, Pointer, TriangleAlert, WifiOff } from 'lucide-react';
import { SHIFT_BOT_MAP } from '@ns13/shared';
import { TAG_LINE } from './crowdLayout';
import { shortName, type Person } from './people';

interface TagState {
  picked: boolean;
  myVote: boolean;
  showColor: boolean;
}

/** How many lines a tag takes, so speech bubbles can keep clear of it. */
export function tagLines(p: Person, { picked, myVote, showColor }: TagState): number {
  return 1 + Number(p.marks > 0) + Number(picked || myVote) + Number(showColor);
}

interface PersonTagProps extends TagState {
  person: Person;
  speaking: boolean;
  /** Whether there is space for more than the name. */
  roomy: boolean;
}

/** The name above someone's head, with everything the others may know about their vote. */
export function PersonTag({ person: p, picked, myVote, showColor, speaking, roomy }: PersonTagProps) {
  const { text, isBot } = shortName(p.name);
  const chosen = picked || myVote;
  return (
    <span
      className={`inline-flex max-w-full flex-col items-stretch overflow-hidden rounded-md border text-center text-[11px] shadow-[0_2px_6px_rgba(0,0,0,0.7)] ${
        chosen
          ? 'border-rose-300 bg-rose-950 text-rose-50'
          : speaking
            ? 'border-slate-100 bg-slate-800 text-white'
            : p.isMe
              ? 'border-cyan-300/80 bg-[#0b2530] text-cyan-50'
              : 'border-white/15 bg-[#0a0d14]/90 text-slate-100'
      }`}
    >
      {chosen && (
        <span className="flex items-center justify-center gap-0.5 bg-rose-300 px-1 text-[10px] font-extrabold text-rose-950" style={{ height: TAG_LINE }}>
          <Pointer className="h-3 w-3 shrink-0" />
          <span className="truncate">{myVote ? 'Your vote' : 'Vote?'}</span>
        </span>
      )}
      {p.marks > 0 && (
        <span className="flex items-center justify-center gap-0.5 bg-amber-300 px-1 text-[10px] font-extrabold text-amber-950" style={{ height: TAG_LINE }}>
          <TriangleAlert className="h-3 w-3 shrink-0" />
          <span className="truncate">{roomy ? `${p.marks} against` : `+${p.marks}`}</span>
        </span>
      )}
      <span className="flex items-center justify-center gap-1 px-1.5 font-bold" style={{ height: TAG_LINE }}>
        {p.hasVoted && <Check className="h-3 w-3 shrink-0 text-emerald-300" strokeWidth={4} />}
        {!p.connected && <WifiOff className="h-3 w-3 shrink-0 text-slate-400" />}
        <span className="truncate">{p.isMe ? 'You' : text}</span>
        {isBot && roomy && <Bot className="h-3 w-3 shrink-0 text-slate-400" />}
      </span>
      {showColor && (
        <span className="truncate px-1 text-[10px] text-slate-300" style={{ height: TAG_LINE }}>
          {SHIFT_BOT_MAP[p.botId].colorName}
        </span>
      )}
    </span>
  );
}
