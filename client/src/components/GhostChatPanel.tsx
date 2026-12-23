import { useState } from 'react';
import type { ChatMessage } from '@ns13/shared';
import { Ghost, MessageSquare, Minimize2 } from 'lucide-react';
import { ChatPanel } from './ChatPanel';

interface GhostChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string, quick?: boolean) => void;
}

export function GhostChatPanel({ messages, onSend }: GhostChatPanelProps) {
  const [open, setOpen] = useState(false);
  const ghostCount = messages.filter(m => m.channel === 'ghost').length;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="absolute right-4 bottom-24 z-20 inline-flex items-center gap-2 rounded-xl border-2 border-cyan-400/55 bg-[#0B0F19]/92 px-3.5 py-2 font-mono text-xs font-black text-cyan-200 shadow-2xl transition hover:bg-cyan-500/20"
      >
        <Ghost className="h-4 w-4 text-cyan-300" />
        <span>Ghost Chat</span>
        {ghostCount > 0 && (
          <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[10px]">{ghostCount}</span>
        )}
      </button>
    );
  }

  return (
    <div className="absolute right-4 bottom-24 z-20 flex h-80 w-80 flex-col overflow-hidden rounded-xl border-2 border-cyan-400/50 bg-[#0B0F19]/95 shadow-2xl">
      <div className="flex items-center justify-between border-b border-night-border bg-cyan-950/40 px-3 py-1.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-cyan-200">
          <MessageSquare className="h-3.5 w-3.5" />
          Ghost Comms
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded p-1 text-slate-400 hover:text-white"
        >
          <Minimize2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1">
        <ChatPanel
          messages={messages}
          localAlive={false}
          canSend={true}
          onSend={onSend}
        />
      </div>
    </div>
  );
}
