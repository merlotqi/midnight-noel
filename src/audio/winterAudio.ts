/**
 * Procedural Web Audio API synthesizer for Midnight Noël.
 * Generates gentle winter wind (filtered noise with slow LFO) and crystalline
 * music-box chimes with zero external audio files. Muted by default.
 */
export class WinterAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private chimeTimer: number | null = null;
  private enabled = false;
  private snowDensity = 0.45;

  // Lydian / Major-9 winter celesta frequencies (C5, D5, E5, G5, A5, B5, D6, E6)
  private readonly scaleHz = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51];

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): boolean {
    this.enabled = next;
    if (next) {
      this.ensureInitialized();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.masterGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.35);
      }
      this.startAmbientChimes();
      this.playChimeNote(this.scaleHz[3], 0.14, 1.8);
    } else {
      this.stopAmbientChimes();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      }
    }
    return this.enabled;
  }

  public setSnowDensity(density: number): void {
    this.snowDensity = Math.max(0, Math.min(1, density));
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    // Higher snow density deepens and slightly raises the winter wind whisper
    this.windFilter.frequency.setTargetAtTime(210 + this.snowDensity * 360, now, 0.3);
    this.windGain.gain.setTargetAtTime(0.08 + this.snowDensity * 0.14, now, 0.3);
  }

  public playTreeBurstChime(): void {
    if (!this.enabled || !this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 987.77, 1318.51];
    notes.forEach((hz, idx) => {
      window.setTimeout(() => {
        if (this.enabled) {
          this.playChimeNote(hz, 0.11 - idx * 0.012, 2.2);
        }
      }, idx * 72);
    });
  }

  public playLanternLaunchChime(): void {
    if (!this.enabled || !this.ctx) return;
    const notes = [587.33, 880.0, 1174.66];
    notes.forEach((hz, idx) => {
      window.setTimeout(() => {
        if (this.enabled) {
          this.playChimeNote(hz, 0.12, 2.6);
        }
      }, idx * 110);
    });
  }

  public playModeMorphSweep(toGalaxy: boolean): void {
    if (!this.enabled || !this.ctx) return;
    const notes = toGalaxy ? [523.25, 783.99, 1046.5, 1318.51] : [1318.51, 987.77, 783.99, 523.25];
    notes.forEach((hz, idx) => {
      window.setTimeout(() => {
        if (this.enabled) {
          this.playChimeNote(hz, 0.09, 2.0);
        }
      }, idx * 85);
    });
  }

  private ensureInitialized(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Generate looping pink-ish winter wind noise buffer
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.6;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 210 + this.snowDensity * 360;
      filter.Q.value = 1.6;
      this.windFilter = filter;

      // Gentle slow wind gust LFO
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 85;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      const windGain = ctx.createGain();
      windGain.gain.value = 0.08 + this.snowDensity * 0.14;
      this.windGain = windGain;

      noiseSrc.connect(filter);
      filter.connect(windGain);
      windGain.connect(master);
      noiseSrc.start();
    } catch {
      // Headless or blocked audio context — fail silently
    }
  }

  private playChimeNote(frequency: number, volume: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, now);

      // Subtle crystalline celesta harmonic
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(frequency * 2.0, now);

      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.16, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.5);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(volume, now + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + duration + 0.05);
      overtone.stop(now + duration + 0.05);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  private startAmbientChimes(): void {
    this.stopAmbientChimes();
    const scheduleNext = () => {
      if (!this.enabled) return;
      const note = this.scaleHz[Math.floor(Math.random() * this.scaleHz.length)];
      this.playChimeNote(note, 0.075, 2.4);
      const delay = 2200 + Math.random() * 3400;
      this.chimeTimer = window.setTimeout(scheduleNext, delay);
    };
    this.chimeTimer = window.setTimeout(scheduleNext, 1600);
  }

  private stopAmbientChimes(): void {
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
  }

  public dispose(): void {
    this.stopAmbientChimes();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
