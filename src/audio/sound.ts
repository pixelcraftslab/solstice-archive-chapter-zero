/**
 * Pure Web Audio API procedural soundscape & SFX synthesizer.
 * Zero external audio files — keeps the HTML5 ZIP tiny and instant-loading.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientGain: GainNode | null = null;
  private ambientStarted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    if (!this.ambientStarted && !this.muted) {
      this.startAmbience();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.muted ? 0 : 0.045, this.ctx.currentTime, 0.15);
    }
    if (!this.muted) {
      this.unlock();
    }
    return this.muted;
  }

  private startAmbience(): void {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.045;
    gain.connect(this.ctx.destination);
    this.ambientGain = gain;

    // Warm D-major9 drone pad (D2, A2, F#3)
    const freqs = [73.42, 110.0, 185.0];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 340;
      osc.connect(filter);
      filter.connect(gain);
      osc.start();
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "sine",
    volume = 0.12,
    slideTo?: number,
    delay = 0
  ): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playMove(): void {
    this.playTone(260, 0.11, "triangle", 0.07, 340);
  }

  public playPrismRotate(): void {
    const notes = [587.33, 659.25, 739.99, 880.0];
    const pick = notes[Math.floor(Math.random() * notes.length)];
    this.playTone(pick, 0.24, "sine", 0.11, pick * 1.12);
    this.playTone(pick * 1.5, 0.18, "triangle", 0.05, undefined, 0.03);
  }

  public playDecoy(): void {
    this.playTone(720, 0.35, "sine", 0.12, 310);
    this.playTone(540, 0.3, "sine", 0.06, 220, 0.12);
  }

  public playAlert(): void {
    this.playTone(220, 0.18, "sawtooth", 0.09, 150);
    this.playTone(185, 0.22, "sawtooth", 0.09, 120, 0.14);
  }

  public playBloom(): void {
    const chord = [293.66, 369.99, 440.0, 587.33, 739.99];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.55, "sine", 0.09, undefined, idx * 0.07);
    });
  }

  public playGateOpen(): void {
    const chord = [220, 293.66, 440, 554.37, 659.25, 880];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.7, "triangle", 0.08, undefined, idx * 0.06);
    });
  }

  public playVictory(): void {
    const fanfare = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];
    fanfare.forEach((f, idx) => {
      this.playTone(f, 0.9, "sine", 0.1, undefined, idx * 0.09);
    });
  }
}
