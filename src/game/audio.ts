/* Every sound in Zin Ops is synthesised here — no audio files, no downloads, nothing to license.
   One noise buffer, one oscillator at a time: gunshots, hits, reloads, footsteps, waves. */

export class GameAudio {
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private master: GainNode | null = null;
  muted = false;

  /** Must be called from a user gesture (the Play button) or browsers keep it suspended. */
  resume() {
    if (!this.context) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
      const length = Math.floor(this.context.sampleRate * 0.5);
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index++) data[index] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    if (this.context.state === "suspended") void this.context.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.context) this.master.gain.value = muted ? 0 : 0.5;
  }

  dispose() {
    void this.context?.close();
    this.context = null;
    this.master = null;
    this.noise = null;
  }

  private get now() {
    return this.context?.currentTime ?? 0;
  }

  private burst(options: { duration: number; volume: number; from: number; to: number; type?: BiquadFilterType }) {
    if (!this.context || !this.noise || !this.master) return;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.playbackRate.value = 1;
    const filter = this.context.createBiquadFilter();
    filter.type = options.type ?? "lowpass";
    filter.frequency.setValueAtTime(options.from, this.now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, options.to), this.now + options.duration);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(options.volume, this.now);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.now + options.duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    source.stop(this.now + options.duration + 0.02);
  }

  private tone(options: { frequency: number; to?: number; duration: number; volume: number; type?: OscillatorType }) {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    oscillator.type = options.type ?? "sine";
    oscillator.frequency.setValueAtTime(options.frequency, this.now);
    if (options.to) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, options.to), this.now + options.duration);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(options.volume, this.now);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.now + options.duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start();
    oscillator.stop(this.now + options.duration + 0.02);
  }

  shot() {
    this.burst({ duration: 0.16, volume: 0.9, from: 5200, to: 320 });
    this.tone({ frequency: 160, to: 48, duration: 0.14, volume: 0.5, type: "triangle" });
  }

  enemyShot() {
    this.burst({ duration: 0.2, volume: 0.35, from: 2400, to: 200 });
  }

  empty() {
    this.tone({ frequency: 900, to: 500, duration: 0.05, volume: 0.18, type: "square" });
  }

  reload() {
    this.burst({ duration: 0.07, volume: 0.3, from: 3200, to: 900, type: "bandpass" });
    window.setTimeout(() => this.burst({ duration: 0.09, volume: 0.35, from: 2200, to: 500, type: "bandpass" }), 240);
  }

  hit() {
    this.tone({ frequency: 1500, to: 1100, duration: 0.06, volume: 0.22, type: "square" });
  }

  headshot() {
    this.tone({ frequency: 2200, to: 1500, duration: 0.1, volume: 0.28, type: "square" });
    this.tone({ frequency: 3200, duration: 0.06, volume: 0.12, type: "sine" });
  }

  kill() {
    this.burst({ duration: 0.3, volume: 0.4, from: 1400, to: 120 });
    this.tone({ frequency: 220, to: 70, duration: 0.28, volume: 0.3, type: "sawtooth" });
  }

  hurt() {
    this.burst({ duration: 0.22, volume: 0.5, from: 700, to: 90 });
    this.tone({ frequency: 120, to: 60, duration: 0.2, volume: 0.35, type: "sine" });
  }

  wave() {
    [440, 554, 659].forEach((frequency, index) => {
      window.setTimeout(() => this.tone({ frequency, duration: 0.5, volume: 0.16, type: "sine" }), index * 110);
    });
  }

  waveClear() {
    [523, 659, 784, 1046].forEach((frequency, index) => {
      window.setTimeout(() => this.tone({ frequency, duration: 0.45, volume: 0.18, type: "triangle" }), index * 90);
    });
  }

  death() {
    this.tone({ frequency: 300, to: 60, duration: 1.1, volume: 0.35, type: "sawtooth" });
    this.burst({ duration: 1.2, volume: 0.4, from: 900, to: 80 });
  }

  step() {
    this.burst({ duration: 0.05, volume: 0.12, from: 900, to: 200, type: "bandpass" });
  }
}
