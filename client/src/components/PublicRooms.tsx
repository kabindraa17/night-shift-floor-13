import { ChevronDown, ChevronUp, Globe, RefreshCw, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MAP_CATALOG, type PublicRoomInfo } from '@ns13/shared';

interface PublicRoomsProps {
  connected: boolean;
  /** False until the player has typed a name. */
  canJoin: boolean;
  busy: boolean;
  onList: () => Promise<PublicRoomInfo[] | null>;
  onJoin: (code: string) => void;
}

const POLL_MS = 6000;

const PHASE_LABEL: Record<PublicRoomInfo['phase'], string> = {
  lobby: 'In lobby',
  playing: 'On shift',
  meeting: 'In a meeting',
  ended: 'Wrapping up'
};

export function PublicRooms({ connected, canJoin, busy, onList, onJoin }: PublicRoomsProps) {
  const [open, setOpen] = useState(false);
  const [rooms, setRooms] = useState<PublicRoomInfo[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const list = await onList();
    if (!mountedRef.current) return null;
    setLoading(false);
    setMessage(list ? null : 'Could not load the room list. Try again.');
    if (list) setRooms(list);
    return list;
  }, [onList]);

  useEffect(() => {
    if (!open || !connected) return;
    void refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [open, connected, refresh]);

  const quickJoin = async () => {
    const list = await refresh();
    if (!list) return;
    const best = list.filter(r => r.joinable).sort((a, b) => b.humans - a.humans)[0];
    if (best) onJoin(best.code);
    else setMessage('No open public rooms right now. Create a lobby and make it public.');
  };

  return (
    <div className="rounded-xl border border-night-border bg-night-bg/60 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen(prev => !prev)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 px-1 font-mono text-xs font-bold text-slate-200 transition hover:text-cyan-200"
        >
          <Globe className="h-4 w-4 text-cyan-300" />
          Public rooms
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
        <div className="flex gap-1.5">
          {open && (
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={!connected || loading}
              aria-label="Refresh room list"
              className="rounded-lg border border-night-border bg-night-panel-2 p-1.5 text-slate-200 transition hover:border-cyan-400 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void quickJoin()}
            disabled={!connected || !canJoin || busy || loading}
            title={canJoin ? undefined : 'Enter your name first'}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            Quick join
          </button>
        </div>
      </div>

      {message && <p className="mt-2 px-1 text-[11px] text-amber-200">{message}</p>}

      {open && (
        <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
          {rooms?.length === 0 && !message && (
            <li className="px-1 py-2 text-xs text-slate-400">No public rooms yet. Create a lobby and make it public.</li>
          )}
          {rooms === null && loading && <li className="px-1 py-2 text-xs text-slate-400">Loading rooms…</li>}
          {rooms?.map(r => (
            <li key={r.code} className="flex items-center justify-between gap-2 rounded-lg border border-night-border bg-night-panel px-2.5 py-1.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{r.hostName}&apos;s shift</p>
                <p className="truncate text-[11px] text-slate-400">
                  {MAP_CATALOG.find(m => m.id === r.mapId)?.name ?? r.mapId} · {PHASE_LABEL[r.phase]}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-slate-300">
                  {r.humans}/{r.capacity}
                </span>
                <button
                  type="button"
                  disabled={!r.joinable || !canJoin || busy}
                  title={canJoin ? undefined : 'Enter your name first'}
                  onClick={() => onJoin(r.code)}
                  className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-40"
                >
                  Join
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
