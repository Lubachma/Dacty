import type { SoundProfile } from '@/db/types';

let ctx: AudioContext | null = null;
let enabled = true;
let profile: SoundProfile = 'soft';

export function setSoundsEnabled(v: boolean): void {
  enabled = v;
}

export function setSoundProfile(next: SoundProfile): void {
  profile = next;
}

function withAudio(run: (audio: AudioContext) => void): void {
  if (!enabled) return;
  try {
    ctx ??= new AudioContext();
    const audio = ctx;
    if (audio.state === 'suspended') {
      void audio.resume().then(() => {
        if (enabled) run(audio);
      }).catch(() => {});
      return;
    }
    run(audio);
  } catch {
    // audio unavailable: stay silent
  }
}

function beep(freq: number, durationMs: number, type: OscillatorType, gainValue: number): void {
  withAudio((audio) => {
    try {
      const now = audio.currentTime;
      const dur = durationMs / 1000;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainValue, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {
      // audio unavailable: stay silent
    }
  });
}

function playMechanical(
  baseFreq: number,
  endFreq: number,
  durationMs: number,
  gainValue: number,
  type: OscillatorType,
): void {
  withAudio((audio) => {
    try {
      const now = audio.currentTime;
      const dur = durationMs / 1000;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
      gain.gain.setValueAtTime(gainValue, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {
      // audio unavailable
    }
  });
}

export const playKey = (): void => {
  if (profile === 'thock') {
    playMechanical(185, 72, 42, 0.055, 'triangle');
  } else if (profile === 'clicky') {
    playMechanical(1900, 620, 18, 0.03, 'square');
  } else {
    beep(600, 30, 'sine', 0.02);
  }
};

export const playError = (): void => beep(160, 80, 'square', 0.03);

export const playSuccess = (): void => {
  beep(520, 90, 'sine', 0.04);
  setTimeout(() => beep(780, 120, 'sine', 0.04), 90);
};
