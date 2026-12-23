import { Camera, Radio, WifiOff, X } from 'lucide-react';
import type { CctvCameraNode, CctvPrivateState } from '@ns13/shared';

interface CctvHudProps {
  cameras: CctvCameraNode[];
  cctvState: CctvPrivateState;
  onSwitchCamera: (cameraId: string) => void;
  onClose: () => void;
}

export function CctvHud({ cameras, cctvState, onSwitchCamera, onClose }: CctvHudProps) {
  if (!cctvState.active) return null;

  const pct =
    cctvState.maxDurationSec > 0
      ? Math.max(0, Math.min(100, (cctvState.remainingSec / cctvState.maxDurationSec) * 100))
      : 0;
  const activeCam = cameras.find(c => c.id === cctvState.activeCameraId) ?? cameras[0];

  return (
    <div className="pointer-events-auto absolute bottom-4 left-1/2 z-30 w-[min(460px,calc(100%-24px))] -translate-x-1/2 rounded-2xl border border-cyan-400/50 bg-[#0B1220]/95 p-3 shadow-2xl backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-extrabold text-rose-400">
            <Radio className="h-3 w-3 animate-pulse" />
            REC
          </span>
          <span className="font-mono text-xs font-bold text-cyan-200">
            {activeCam ? activeCam.name : 'SECURITY FEED'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-extrabold tabular-nums text-white">
            {cctvState.remainingSec.toFixed(1)}s
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-night-border bg-night-panel-2 px-2 py-1 font-mono text-[10px] font-bold text-slate-200 hover:border-rose-400"
          >
            <X className="h-3 w-3" />
            ESC
          </button>
        </div>
      </div>

      {/* Live Draining Signal Bar */}
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-150 ${
            pct < 25 ? 'bg-rose-400' : 'bg-cyan-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {cctvState.blackoutStatic ? (
        <div className="mt-2.5 flex items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 py-2 font-mono text-xs font-bold text-rose-200">
          <WifiOff className="h-4 w-4" />
          POWER OUTAGE — SIGNAL LOST
        </div>
      ) : (
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {cameras.map((cam, idx) => {
            const selected = cam.id === cctvState.activeCameraId;
            return (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSwitchCamera(cam.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 font-mono text-[11px] font-bold transition ${
                  selected
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-night-border bg-night-bg text-slate-300 hover:border-slate-500'
                }`}
              >
                <Camera className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  [{idx + 1}] {cam.name.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
