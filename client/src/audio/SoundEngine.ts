import type { ArenaTheme } from '@ns13/shared';

export type SfxName =
  | 'footstep'
  | 'task_click'
  | 'task_complete'
  | 'blackout_drop'
  | 'power_restore'
  | 'medic_clang'
  | 'takedown'
  | 'takedown_victim'
  | 'kill_windup'
  | 'kill_slash'
  | 'kill_zap'
  | 'kill_laser'
  | 'kill_thud'
  | 'vent_open'
  | 'vent_move'
  | 'stun'
  | 'alert_beep'
  | 'glitch'
  | 'meeting_chime'
  | 'vote'
  | 'vote_tick'
  | 'vote_tick_urgent'
  | 'eject_whoosh'
  | 'lockdown_slam'
  | 'chat_ping'
  | 'radio'
  | 'hour_chime'
  | 'elevator_ding'
  | 'thirteenth_hour'
  | 'haunt'
  | 'knock'
  | 'lure'
  | 'manager_beat'
  | 'manager_alert'
  | 'manager_attack'
  | 'emote'
  | 'achievement'
  | 'goal_done'
  | 'victory'
  | 'defeat';

export type LoopName = 'ac_hum' | 'klaxon' | 'heartbeat';

export interface AudioSettings {
  volume: number;
  muted: boolean;
}

const STORAGE_KEY = 'ns13.audio';

function loadSettings(): AudioSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { volume: 0.65, muted: false };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : 0.65;
    const muted = typeof parsed.muted === 'boolean' ? parsed.muted : false;
    return { volume, muted };
  } catch {
    return { volume: 0.65, muted: false };
  }
}

function saveSettings(s: AudioSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/** Room tone per map: a mains hum plus filtered noise, which reads as machinery indoors and wind outdoors. */
const AMBIENCE: Record<ArenaTheme, { humHz: number; humGain: number; airHz: number; airGain: number; gustHz: number }> = {
  lobby: { humHz: 55, humGain: 0.028, airHz: 190, airGain: 0.015, gustHz: 0 },
  corporate: { humHz: 55, humGain: 0.028, airHz: 190, airGain: 0.015, gustHz: 0 },
  archive: { humHz: 43, humGain: 0.04, airHz: 120, airGain: 0.026, gustHz: 0 },
  skybridge: { humHz: 62, humGain: 0.01, airHz: 420, airGain: 0.022, gustHz: 0.11 },
  rooftop: { humHz: 50, humGain: 0.012, airHz: 560, airGain: 0.024, gustHz: 0.17 }
};

interface ActiveLoop {
  stop: () => void;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: AudioSettings = loadSettings();
  private readonly loops = new Map<LoopName, ActiveLoop>();
  private readonly listeners = new Set<(s: AudioSettings) => void>();

  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.applyGain();
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  subscribe(fn: (s: AudioSettings) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emitSettings(): void {
    const snap = this.getSettings();
    for (const fn of this.listeners) fn(snap);
  }

  private applyGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.settings.muted ? 0 : this.settings.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
  }

  setVolume(vol: number): void {
    this.settings = {
      ...this.settings,
      volume: Math.max(0, Math.min(1, vol)),
      muted: vol > 0 ? false : this.settings.muted
    };
    saveSettings(this.settings);
    this.applyGain();
    this.emitSettings();
  }

  setMuted(muted: boolean): void {
    this.settings = { ...this.settings, muted };
    saveSettings(this.settings);
    this.applyGain();
    this.emitSettings();
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    gainVal: number,
    delaySec = 0,
    dest?: AudioNode
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const t0 = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + durationSec);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainVal, t0 + Math.min(0.01, durationSec * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    osc.connect(g);
    g.connect(dest ?? this.masterGain);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.02);
  }

  private playNoise(
    durationSec: number,
    filterType: BiquadFilterType,
    freq: number,
    endFreq: number,
    gainVal: number,
    delaySec = 0,
    dest?: AudioNode
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + delaySec;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + durationSec);
    }
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest ?? this.masterGain);
    src.start(t0);
    src.stop(t0 + durationSec + 0.02);
  }

  /**
   * Plays a sound effect with distance-based volume attenuation and stereo left/right panning.
   */
  playSpatial(name: SfxName, dx: number, dy: number, maxDist = 560): void {
    if (!this.ctx || !this.masterGain) return;
    const dist = Math.hypot(dx, dy);
    if (dist > maxDist * 1.15) return;
    const atten = Math.max(0.14, 1 - (dist / maxDist) * 0.86);
    const panVal = Math.max(-0.85, Math.min(0.85, dx / 360));

    const gainNode = this.ctx.createGain();
    gainNode.gain.value = atten;

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = panVal;
      gainNode.connect(panner);
      panner.connect(this.masterGain);
    } else {
      gainNode.connect(this.masterGain);
    }

    this.playTo(name, gainNode);
  }

  play(name: SfxName): void {
    if (!this.ctx || !this.masterGain) return;
    this.playTo(name, this.masterGain);
  }

  private playTo(name: SfxName, dest: AudioNode): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    switch (name) {
      case 'footstep':
        this.playNoise(0.02, 'bandpass', 580 + Math.random() * 140, 420, 0.06, 0, dest);
        break;
      case 'task_click':
        this.playTone(1200, 1050, 0.045, 'sine', 0.12, 0, dest);
        break;
      case 'task_complete':
        this.playTone(587.33, 587.33, 0.12, 'triangle', 0.16, 0, dest);
        this.playTone(880, 880, 0.22, 'triangle', 0.18, 0.1, dest);
        break;
      case 'blackout_drop':
        this.playTone(400, 60, 0.55, 'sawtooth', 0.22, 0, dest);
        this.playNoise(0.25, 'lowpass', 500, 90, 0.12, 0.05, dest);
        break;
      case 'hour_chime':
        this.playTone(392, 390, 0.9, 'sine', 0.14, 0, dest);
        this.playTone(784, 780, 0.5, 'sine', 0.05, 0, dest);
        break;
      case 'goal_done':
        this.playTone(659.25, 659.25, 0.3, 'sine', 0.1, 0, dest);
        this.playTone(987.77, 985, 0.55, 'sine', 0.09, 0.14, dest);
        break;
      case 'elevator_ding':
        this.playTone(1318.5, 1312, 1.1, 'sine', 0.16, 0, dest);
        this.playTone(2637, 2624, 0.5, 'sine', 0.05, 0, dest);
        this.playTone(1046.5, 1041, 1.3, 'sine', 0.14, 0.32, dest);
        break;
      case 'thirteenth_hour':
        for (let i = 0; i < 3; i++) {
          this.playTone(98, 96, 1.4, 'triangle', 0.3, i * 0.9, dest);
          this.playTone(233, 228, 1.1, 'sine', 0.14, i * 0.9, dest);
        }
        break;
      case 'haunt':
        this.playTone(310, 92, 1.1, 'sine', 0.2, 0, dest);
        this.playTone(328, 97, 1.1, 'sine', 0.14, 0.04, dest);
        this.playNoise(0.9, 'bandpass', 700, 2600, 0.07, 0.05, dest);
        break;
      case 'knock':
        // Three slow raps on a hollow door
        for (let i = 0; i < 3; i++) {
          this.playNoise(0.05, 'lowpass', 900, 240, 0.3, i * 0.24, dest);
          this.playTone(172, 88, 0.13, 'triangle', 0.34, i * 0.24, dest);
        }
        break;
      case 'lure':
        // An old desk phone
        for (let i = 0; i < 6; i++) {
          this.playTone(i % 2 ? 1180 : 940, i % 2 ? 1180 : 940, 0.09, 'square', 0.12, i * 0.09, dest);
        }
        break;
      case 'manager_beat':
        this.playTone(66, 34, 0.16, 'sine', 0.42, 0, dest);
        this.playTone(56, 30, 0.15, 'sine', 0.3, 0.17, dest);
        break;
      case 'manager_alert':
        this.playTone(1240, 410, 0.7, 'sawtooth', 0.12, 0, dest);
        this.playTone(1310, 388, 0.7, 'sawtooth', 0.1, 0.02, dest);
        this.playNoise(0.6, 'bandpass', 2600, 500, 0.12, 0, dest);
        break;
      case 'manager_attack':
        this.playNoise(0.7, 'lowpass', 900, 60, 0.45, 0, dest);
        this.playTone(1480, 220, 0.8, 'sawtooth', 0.18, 0, dest);
        this.playTone(1390, 205, 0.8, 'sawtooth', 0.16, 0.03, dest);
        this.playTone(70, 26, 1.4, 'sine', 0.42, 0.1, dest);
        break;
      case 'emote':
        this.playTone(620, 880, 0.08, 'triangle', 0.09, 0, dest);
        break;
      case 'achievement':
        this.playTone(659.25, 659.25, 0.14, 'triangle', 0.15, 0, dest);
        this.playTone(987.77, 987.77, 0.16, 'triangle', 0.15, 0.1, dest);
        this.playTone(1318.5, 1318.5, 0.4, 'triangle', 0.17, 0.2, dest);
        break;
      case 'power_restore':
        this.playTone(140, 540, 0.42, 'triangle', 0.18, 0, dest);
        this.playTone(540, 810, 0.24, 'sine', 0.14, 0.22, dest);
        break;
      case 'medic_clang':
        this.playTone(520, 500, 0.26, 'triangle', 0.22, 0, dest);
        this.playTone(1380, 1320, 0.22, 'sine', 0.18, 0, dest);
        this.playTone(2230, 2100, 0.18, 'sine', 0.14, 0, dest);
        break;
      case 'takedown':
        this.playNoise(0.18, 'lowpass', 260, 55, 0.34, 0, dest);
        this.playTone(130, 42, 0.22, 'sawtooth', 0.26, 0, dest);
        this.playTone(480, 95, 0.14, 'triangle', 0.18, 0.02, dest);
        break;
      case 'takedown_victim':
        this.playNoise(0.26, 'lowpass', 340, 50, 0.42, 0, dest);
        this.playTone(150, 34, 0.55, 'sawtooth', 0.32, 0, dest);
        this.playNoise(0.22, 'bandpass', 2200, 480, 0.24, 0.04, dest);
        this.playTone(520, 110, 0.36, 'square', 0.14, 0.08, dest);
        this.playTone(92, 42, 0.85, 'sine', 0.24, 0.2, dest);
        break;
      case 'kill_windup':
        this.playTone(210, 740, 0.28, 'sawtooth', 0.12, 0, dest);
        this.playTone(620, 1380, 0.22, 'sine', 0.1, 0.04, dest);
        this.playNoise(0.16, 'bandpass', 1800, 3200, 0.08, 0.04, dest);
        break;
      case 'kill_slash':
        this.playNoise(0.14, 'highpass', 2600, 700, 0.28, 0, dest);
        this.playTone(1550, 240, 0.16, 'sawtooth', 0.22, 0, dest);
        this.playTone(145, 36, 0.32, 'triangle', 0.36, 0.02, dest);
        this.playNoise(0.22, 'lowpass', 360, 65, 0.36, 0.03, dest);
        break;
      case 'kill_zap':
        this.playTone(1120, 180, 0.26, 'square', 0.22, 0, dest);
        this.playTone(660, 1420, 0.09, 'sawtooth', 0.18, 0.05, dest);
        this.playNoise(0.24, 'bandpass', 2400, 820, 0.26, 0, dest);
        this.playTone(110, 44, 0.26, 'sine', 0.28, 0.06, dest);
        break;
      case 'kill_laser':
        this.playTone(920, 110, 0.38, 'sawtooth', 0.26, 0, dest);
        this.playTone(460, 58, 0.42, 'square', 0.18, 0.02, dest);
        this.playNoise(0.32, 'bandpass', 1600, 260, 0.28, 0.02, dest);
        break;
      case 'kill_thud':
        this.playNoise(0.18, 'lowpass', 220, 52, 0.32, 0, dest);
        this.playTone(118, 38, 0.22, 'sine', 0.34, 0, dest);
        break;
      case 'vent_open':
        this.playNoise(0.09, 'bandpass', 1500, 420, 0.22, 0, dest);
        this.playTone(410, 165, 0.13, 'triangle', 0.2, 0, dest);
        this.playTone(860, 620, 0.11, 'sine', 0.12, 0.02, dest);
        break;
      case 'vent_move':
        this.playNoise(0.14, 'bandpass', 920, 340, 0.14, 0, dest);
        this.playTone(230, 140, 0.12, 'triangle', 0.11, 0, dest);
        break;
      case 'stun':
        this.playTone(980, 220, 0.22, 'square', 0.18, 0, dest);
        this.playNoise(0.15, 'highpass', 1800, 600, 0.12, 0, dest);
        break;
      case 'alert_beep':
        this.playTone(880, 880, 0.11, 'square', 0.13, 0, dest);
        this.playTone(880, 880, 0.11, 'square', 0.13, 0.16, dest);
        break;
      case 'glitch':
        this.playNoise(0.28, 'bandpass', 2400, 650, 0.22, 0, dest);
        this.playTone(320, 90, 0.14, 'sawtooth', 0.12, 0.04, dest);
        break;
      case 'meeting_chime':
        this.playTone(523.25, 523.25, 0.35, 'triangle', 0.2, 0, dest);
        this.playTone(659.25, 659.25, 0.35, 'triangle', 0.2, 0.12, dest);
        this.playTone(783.99, 783.99, 0.5, 'triangle', 0.22, 0.24, dest);
        break;
      case 'vote':
        this.playTone(720, 860, 0.06, 'sine', 0.14, 0, dest);
        break;
      case 'vote_tick':
        this.playTone(840, 760, 0.045, 'triangle', 0.11, 0, dest);
        break;
      case 'vote_tick_urgent':
        this.playTone(1080, 980, 0.055, 'triangle', 0.15, 0, dest);
        this.playTone(1320, 1220, 0.045, 'sine', 0.09, 0.07, dest);
        break;
      case 'eject_whoosh':
        this.playNoise(0.85, 'bandpass', 1200, 180, 0.24, 0, dest);
        this.playTone(220, 75, 0.7, 'sine', 0.14, 0, dest);
        break;
      case 'lockdown_slam':
        this.playNoise(0.22, 'lowpass', 320, 70, 0.28, 0, dest);
        this.playTone(180, 52, 0.28, 'triangle', 0.24, 0, dest);
        this.playTone(840, 780, 0.22, 'sine', 0.1, 0.03, dest);
        break;
      case 'radio':
        this.playNoise(0.09, 'bandpass', 1900, 1500, 0.12, 0, dest);
        this.playTone(1250, 1250, 0.06, 'square', 0.03, 0.09, dest);
        this.playNoise(0.05, 'bandpass', 1600, 1200, 0.08, 0.17, dest);
        break;
      case 'chat_ping':
        this.playTone(920, 1180, 0.07, 'sine', 0.09, 0, dest);
        break;
      case 'victory':
        this.playTone(523.25, 523.25, 0.18, 'triangle', 0.18, 0, dest);
        this.playTone(659.25, 659.25, 0.18, 'triangle', 0.18, 0.12, dest);
        this.playTone(783.99, 783.99, 0.2, 'triangle', 0.18, 0.24, dest);
        this.playTone(1046.5, 1046.5, 0.48, 'triangle', 0.22, 0.36, dest);
        break;
      case 'defeat':
        this.playTone(392, 392, 0.22, 'sawtooth', 0.14, 0, dest);
        this.playTone(349.23, 349.23, 0.24, 'sawtooth', 0.14, 0.18, dest);
        this.playTone(311.13, 277.18, 0.55, 'sawtooth', 0.16, 0.38, dest);
        break;
    }
  }

  startLoop(name: LoopName, theme: ArenaTheme = 'corporate'): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.loops.has(name)) return;

    if (name === 'ac_hum') {
      const tone = AMBIENCE[theme];
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = tone.humHz;
      const g = this.ctx.createGain();
      g.gain.value = tone.humGain;
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start();

      let noiseSrc: AudioBufferSourceNode | null = null;
      let gust: OscillatorNode | null = null;
      if (this.noiseBuffer) {
        noiseSrc = this.ctx.createBufferSource();
        noiseSrc.buffer = this.noiseBuffer;
        noiseSrc.loop = true;
        const lpf = this.ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = tone.airHz;
        const ng = this.ctx.createGain();
        ng.gain.value = tone.airGain;
        if (tone.gustHz > 0) {
          gust = this.ctx.createOscillator();
          gust.frequency.value = tone.gustHz;
          const depth = this.ctx.createGain();
          depth.gain.value = tone.airGain * 0.6;
          gust.connect(depth);
          depth.connect(ng.gain);
          gust.start();
        }
        noiseSrc.connect(lpf);
        lpf.connect(ng);
        ng.connect(this.masterGain);
        noiseSrc.start();
      }

      this.loops.set(name, {
        stop: () => {
          try {
            osc.stop();
            osc.disconnect();
            noiseSrc?.stop();
            noiseSrc?.disconnect();
            gust?.stop();
            gust?.disconnect();
          } catch {
            // Already stopped
          }
        }
      });
      return;
    }

    if (name === 'heartbeat') {
      const pulseBeat = () => {
        // Atmospheric low lub-dub tension heartbeat during Power Outage
        this.playTone(64, 34, 0.15, 'sine', 0.2, 0);
        this.playTone(54, 30, 0.14, 'sine', 0.14, 0.19);
      };
      pulseBeat();
      const timer = window.setInterval(pulseBeat, 1050);
      this.loops.set(name, {
        stop: () => window.clearInterval(timer)
      });
      return;
    }

    // klaxon: alternating 660Hz / 880Hz square pulse every 0.45s
    let high = false;
    const pulse = () => {
      high = !high;
      this.playTone(high ? 880 : 660, high ? 840 : 620, 0.34, 'square', 0.09);
    };
    pulse();
    const timer = window.setInterval(pulse, 450);
    this.loops.set(name, {
      stop: () => window.clearInterval(timer)
    });
  }

  stopLoop(name: LoopName): void {
    const active = this.loops.get(name);
    if (!active) return;
    active.stop();
    this.loops.delete(name);
  }
}

export const sound = new SoundEngine();
