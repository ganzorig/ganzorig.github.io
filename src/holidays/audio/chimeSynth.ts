/**
 * Web Audio API crystalline celesta & winter wind synthesizer.
 * Zero external audio files; muted by default until user enables sound.
 */

// C Lydian / shimmering winter bell pentatonic frequencies (Hz)
const CHIME_SCALE = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  783.99, // G5
  987.77, // B5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1479.98, // F#6
  1567.98, // G6
];

export class HolidayChimeSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private enabled = true;
  private lastHoverTime = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Silently initializes/resumes AudioContext on the first user gesture
   * so default-on chimes work smoothly under browser autoplay policies.
   */
  public unlock(): void {
    if (!this.enabled) return;
    this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.24;
      this.masterGain.connect(this.ctx.destination);
      this.setupWindBed();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private setupWindBed(): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish winter breeze noise
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.45;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start();

    this.windNode = source;
    this.windFilter = filter;
    this.windGain = gain;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      // Gentle confirmation bell note when sound is turned on
      this.playTone(1046.5, 0.14, 1.35, 0);
      this.playTone(1567.98, 0.08, 1.65, 0.09);
    } else if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
    }
  }

  private playTone(
    freq: number,
    volume: number,
    decaySeconds: number,
    delaySeconds = 0
  ): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime + delaySeconds;

    // Fundamental crystal sine
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Delicate bell harmonic overtone (2.756x ratio gives glass/celesta shimmer)
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.756, now);

    // Subtle octave shimmer
    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2.003, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(volume, now + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + decaySeconds);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(volume * 0.24, now + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + decaySeconds * 0.42);

    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, now);
    g3.gain.linearRampToValueAtTime(volume * 0.16, now + 0.014);
    g3.gain.exponentialRampToValueAtTime(0.0001, now + decaySeconds * 0.78);

    osc1.connect(g1).connect(this.masterGain);
    osc2.connect(g2).connect(this.masterGain);
    osc3.connect(g3).connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    const stopAt = now + decaySeconds + 0.05;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  }

  public playHoverChime(seed: number): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastHoverTime < 85) return;
    this.lastHoverTime = now;

    const index = Math.abs(Math.floor(seed)) % CHIME_SCALE.length;
    const freq = CHIME_SCALE[index];
    this.playTone(freq, 0.15, 1.45, 0);
  }

  public playWishChime(): void {
    if (!this.enabled) return;
    const rootIdx = Math.floor(Math.random() * 5);
    const notes = [
      CHIME_SCALE[rootIdx],
      CHIME_SCALE[rootIdx + 2],
      CHIME_SCALE[rootIdx + 5],
    ];
    notes.forEach((freq, i) => {
      this.playTone(freq, 0.16 - i * 0.02, 1.9, i * 0.075);
    });
  }

  public playStarIgnitionChime(): void {
    if (!this.enabled) return;
    const chord = [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98];
    chord.forEach((freq, i) => {
      this.playTone(freq, 0.11, 2.8, i * 0.06);
    });
  }

  public setBlizzardIntensity(intensity: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const clamped = this.enabled ? Math.max(0, Math.min(1, intensity)) : 0;
    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(0.0001 + clamped * 0.22, now, 0.14);
    this.windFilter.frequency.setTargetAtTime(420 + clamped * 920, now, 0.18);
  }

  public dispose(): void {
    try {
      this.windNode?.stop();
    } catch {
      // ignore if already stopped
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
