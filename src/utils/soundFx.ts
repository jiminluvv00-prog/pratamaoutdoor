type SoundName =
  | 'key'
  | 'tap'
  | 'pop'
  | 'tab'
  | 'add'
  | 'rem'
  | 'err'
  | 'search'
  | 'magic'
  | 'cash'
  | 'login'
  | 'out';

class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.muted) return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    delay: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    freqEnd?: number
  ) {
    const c = this.ensureContext();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    const start = c.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (freqEnd) {
      o.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
    }
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    o.connect(g);
    g.connect(c.destination);
    o.start(start);
    o.stop(start + duration + 0.05);
  }

  public play(name: SoundName) {
    if (this.muted) return;
    try {
      switch (name) {
        case 'key':
          this.tone(1300, 0, 0.03, 'sine', 0.02);
          break;
        case 'tap':
          this.tone(660, 0, 0.07, 'triangle', 0.06);
          break;
        case 'pop':
          this.tone(440, 0, 0.1, 'sine', 0.07, 880);
          break;
        case 'tab':
          this.tone(520, 0, 0.12, 'sine', 0.05, 780);
          break;
        case 'add':
          this.tone(784, 0, 0.12, 'sine', 0.08);
          this.tone(1175, 0.07, 0.18, 'sine', 0.07);
          break;
        case 'rem':
          this.tone(520, 0, 0.14, 'sine', 0.07, 330);
          break;
        case 'err':
          this.tone(190, 0, 0.14, 'square', 0.03);
          this.tone(150, 0.12, 0.18, 'square', 0.03);
          break;
        case 'search':
          this.tone(900, 0, 0.09, 'sine', 0.06, 1300);
          this.tone(1300, 0.09, 0.11, 'sine', 0.05);
          break;
        case 'magic':
          [523, 659, 784, 988, 1319].forEach((f, i) =>
            this.tone(f, i * 0.06, 0.25, 'sine', 0.06)
          );
          break;
        case 'cash':
          this.tone(1568, 0.04, 0.1, 'triangle', 0.07);
          this.tone(2093, 0.11, 0.38, 'triangle', 0.07);
          [523, 659, 784].forEach((f) => this.tone(f, 0.22, 0.55, 'sine', 0.05));
          break;
        case 'login':
          [392, 523, 659, 784].forEach((f, i) =>
            this.tone(f, i * 0.08, 0.45, 'sine', 0.07)
          );
          break;
        case 'out':
          [784, 587, 392].forEach((f, i) =>
            this.tone(f, i * 0.08, 0.25, 'sine', 0.06)
          );
          break;
      }
    } catch {
      // Audio playback blocked or unavailable
    }
  }
}

export const soundFx = new SoundEffects();
