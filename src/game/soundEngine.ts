// Zero-dependency procedural Web Audio API sound engine for SILICON EMPIRE.
// Synthesizes subtle, tactile engineering feedback using pure oscillators & noise buffers.

const MUTE_STORAGE_KEY = 'silicon_empire_muted_v1';

let audioCtx: AudioContext | null = null;
let hasUserGesture = false;
let mutedState: boolean = readInitialMuted();
let lastSliderTickMs = 0;

function readInitialMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isSoundMuted(): boolean {
  return mutedState;
}

export function setSoundMuted(muted: boolean): void {
  mutedState = muted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }
}

export function toggleSoundMuted(): boolean {
  const next = !mutedState;
  setSoundMuted(next);
  if (!next) {
    unlockAudioContext();
    playTick();
  }
  return next;
}

export function unlockAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  hasUserGesture = true;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      audioCtx = new AudioContextClass();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getReadyCtx(): AudioContext | null {
  if (mutedState || !hasUserGesture) return null;
  if (!audioCtx) return unlockAudioContext();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
    return null;
  }
  return audioCtx;
}

/** Soft mechanical switch tick for tab switches & button taps */
export function playTick(): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.028);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.034);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  } catch {
    // Ignore restricted/headless audio errors
  }
}

/** Subtle rate-limited micro-click when dragging range sliders */
export function playSliderTick(): void {
  const nowMs = Date.now();
  if (nowMs - lastSliderTickMs < 48) return;
  lastSliderTickMs = nowMs;

  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1080, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.016);

    gain.gain.setValueAtTime(0.016, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.019);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  } catch {
    // Ignore
  }
}

/** Rising harmonic tech chord when R&D research completes */
export function playRdComplete(): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880]; // A major ascending arpeggio
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      const start = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(0.038, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.35);
    });
  } catch {
    // Ignore
  }
}

/** Futuristic laser-sweep hum during Chip Tape-Out launch sequence */
export function playTapeOutSweep(): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // 1. Rising laser harmonic sweep
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(420, now + 1.2);

    osc2.frequency.setValueAtTime(280, now);
    osc2.frequency.exponentialRampToValueAtTime(1240, now + 0.9);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.95);
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.14);
    gain.gain.setValueAtTime(0.028, now + 0.82);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.25);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.28);
    osc2.stop(now + 1.28);

    // 2. Subtle filtered white-noise laser shimmer
    const bufferSize = Math.floor(ctx.sampleRate * 0.9);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.4;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'highpass';
    nFilter.frequency.setValueAtTime(2800, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(0.012, now + 0.18);
    nGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.92);

    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.95);
  } catch {
    // Ignore
  }
}

/** Warm metallic chime on Contract completion & Platinum/Gold press awards */
export function playAwardChime(tier: 'platinum' | 'gold' | 'silver' = 'gold'): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes =
      tier === 'platinum'
        ? [587.33, 739.99, 880, 1174.66] // D5 F#5 A5 D6
        : tier === 'gold'
        ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
        : [493.88, 622.25, 739.99]; // B4 D#5 F#5

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.075;

      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      overtone.frequency.setValueAtTime(freq * 2.0, start);

      const ovGain = ctx.createGain();
      ovGain.gain.value = 0.22;

      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(0.042, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.45);

      osc.connect(gain);
      overtone.connect(ovGain);
      ovGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + 0.48);
      overtone.stop(start + 0.48);
    });
  } catch {
    // Ignore
  }
}

/** Short low double-beep for Breaking Industry News & Overheat warnings */
export function playAlertBeep(): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + offset;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, start);
      osc.frequency.exponentialRampToValueAtTime(220, start + 0.09);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.036, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.11);
    });
  } catch {
    // Ignore
  }
}

/** Urgent dual-tone digital klaxon for Silicon Errata hardware bug alerts */
export function playErrataAlarm(): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const pulses = [
      { offset: 0, f1: 520, f2: 390 },
      { offset: 0.16, f1: 520, f2: 340 },
      { offset: 0.34, f1: 440, f2: 260 },
    ];
    for (const p of pulses) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + p.offset;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(p.f1, start);
      osc.frequency.exponentialRampToValueAtTime(p.f2, start + 0.11);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.042, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.13);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.14);
    }
  } catch {
    // Ignore
  }
}

/** Triumphant rising chord fanfare for IPO Launch & Competitor M&A Buyouts */
export function playAcquisitionFanfare(): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77]; // G4 B4 D5 G5 B5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.068;

      osc.type = 'triangle';
      harmonic.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      harmonic.frequency.setValueAtTime(freq * 1.5, start);

      const hGain = ctx.createGain();
      hGain.gain.value = 0.18;

      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(0.045, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.56);

      osc.connect(gain);
      harmonic.connect(hGain);
      hGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + 0.6);
      harmonic.stop(start + 0.6);
    });
  } catch {
    // Ignore
  }
}

/** Crisp ascending pentatonic sparkle chime when unlocking a Career Milestone */
export function playMilestoneChime(): void {
  const ctx = getReadyCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5 E5 G5 C6 E6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.055;
      osc.type = idx >= 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(0.036, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // Ignore
  }
}

// Backward-compatible aliases
export const playClickSound = playTick;
export const playSuccessChime = () => playAwardChime('silver');
