import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { sound, type AudioSettings } from '../audio/SoundEngine';

export function VolumeControl() {
  const [audio, setAudio] = useState<AudioSettings>(() => sound.getSettings());

  useEffect(() => sound.subscribe(setAudio), []);

  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg border border-night-border bg-night-bg px-2 py-1">
      <button
        type="button"
        onClick={() => {
          sound.unlock();
          sound.setMuted(!audio.muted);
        }}
        title={audio.muted ? 'Unmute Audio' : 'Mute Audio'}
        className="text-slate-300 transition hover:text-cyan-300"
      >
        {audio.muted || audio.volume === 0 ? (
          <VolumeX className="h-3.5 w-3.5 text-rose-400" />
        ) : (
          <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
        )}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={audio.muted ? 0 : audio.volume}
        onChange={e => {
          sound.unlock();
          sound.setVolume(Number(e.target.value));
        }}
        aria-label="Master Volume"
        className="h-1.5 w-16 cursor-pointer accent-cyan-400"
      />
    </div>
  );
}
