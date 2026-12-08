class SoundEngine {
  public enabled = true;
  private ctx: AudioContext | null = null;

  public init(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public playTone(
    freq: number,
    type: OscillatorType = 'sine',
    duration = 0.2,
    gainVal = 0.14,
    delay = 0
  ): void {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + delay);
      gain.gain.setValueAtTime(gainVal, this.ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(this.ctx.currentTime + delay);
      osc.stop(this.ctx.currentTime + delay + duration);
    } catch {}
  }

  public click(): void {
    this.playTone(540, 'triangle', 0.08, 0.09);
  }

  public reveal(): void {
    this.playTone(440, 'sine', 0.15, 0.12, 0);
    this.playTone(659.25, 'sine', 0.25, 0.14, 0.09);
  }

  public powerClash(): void {
    this.playTone(320, 'sawtooth', 0.14, 0.1, 0);
    this.playTone(480, 'triangle', 0.18, 0.12, 0.08);
    this.playTone(720, 'sine', 0.26, 0.14, 0.16);
  }

  public shieldBlock(): void {
    this.playTone(880, 'triangle', 0.12, 0.15, 0);
    this.playTone(1174.66, 'sine', 0.3, 0.16, 0.07);
  }

  public dailyDouble(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.playTone(f, 'triangle', 0.22, 0.15, i * 0.08)
    );
  }

  public timesUp(): void {
    this.playTone(220, 'sawtooth', 0.28, 0.18, 0);
    this.playTone(196, 'sawtooth', 0.45, 0.18, 0.24);
  }

  public correct(): void {
    this.playTone(587.33, 'sine', 0.14, 0.14, 0);
    this.playTone(880, 'sine', 0.3, 0.16, 0.1);
  }

  public spin(): void {
    this.playTone(620 + Math.random() * 240, 'sine', 0.05, 0.06);
  }
}

export const SoundFX = new SoundEngine();
