// One mix for the whole shift. Only the voice bus feeds the intercom meter.
export class SoundEffects {
  private context?: AudioContext;
  private master?: GainNode;
  private weather?: GainNode;
  private noise?: AudioBuffer;
  private voice?: AudioBufferSourceNode;
  private generation = 0;
  private clips = new Map<string, Promise<ArrayBuffer>>();
  private decoded = new Map<string, Promise<AudioBuffer>>();
  private thunder?: number;
  private muted = false;
  private ambient = false;
  analyser?: AnalyserNode;

  preload(url: string) {
    if (!this.clips.has(url)) {
      this.clips.set(url, fetch(url).then(res => {
        if (!res.ok) throw new Error("Missing recording");
        return res.arrayBuffer();
      }).catch(() => { this.clips.delete(url); return new ArrayBuffer(0); }));
    }
    if (this.context) void this.decode(url).catch(() => this.decoded.delete(url));
  }

  private async decode(url: string) {
    if (!url.startsWith("/")) {
      const bytes = Uint8Array.from(atob(url.replace(/^data:audio\/[^,]+,/, "")), c => c.charCodeAt(0));
      return this.context!.decodeAudioData(bytes.buffer);
    }
    if (!this.decoded.has(url)) {
      const bytes = this.clips.get(url);
      if (!bytes) throw new Error("Missing recording");
      this.decoded.set(url, bytes.then(data => this.context!.decodeAudioData(data.slice(0))));
    }
    return this.decoded.get(url)!;
  }

  unlock() {
    if (typeof AudioContext === "undefined") return;
    if (!this.context) {
      const ctx = this.context = new AudioContext();
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.68;
      this.analyser.connect(this.master);
      this.weather = ctx.createGain();
      this.weather.gain.value = 0;
      this.weather.connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      // Pink spectrum from three independent low-pass bands.
      let a = 0, b = 0, c = 0;
      for (let i = 0; i < data.length; i++) {
        const x = Math.random() * 2 - 1;
        a = 0.99765 * a + x * 0.099;
        b = 0.963 * b + x * 0.296;
        c = 0.57 * c + x * 1.053;
        data[i] = (a + b + c + x * 0.185) * 0.19;
      }
      for (const hz of [490, 3300]) {
        const rain = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
        rain.buffer = this.noise;
        rain.loop = true;
        filter.type = "bandpass";
        filter.frequency.value = hz;
        filter.Q.value = 0.65;
        rain.connect(filter).connect(this.weather);
        rain.start(0, hz / 1000);
      }
      this.ambience(true);
      this.thunder = window.setInterval(() => {
        if (this.ambient && !this.muted && !document.hidden) this.burst(0, 3.8, 82, 0.38, "lowpass", 0.62);
      }, 23500);
      for (const url of this.clips.keys()) this.preload(url);
    }
    void this.context.resume().catch(() => {});
  }

  ambience(on: boolean) {
    this.ambient = on;
    if (this.context) this.weather?.gain.setTargetAtTime(on ? 0.11 : 0, this.context.currentTime, 0.2);
  }

  mute(value: boolean) {
    this.muted = value;
    if (this.context) this.master?.gain.setTargetAtTime(value ? 0 : 0.85, this.context.currentTime, 0.012);
  }

  stopVoice() {
    this.generation++;
    this.voice?.stop();
    this.voice = undefined;
  }

  async play(url: string, delay = 0) {
    this.stopVoice();
    const token = this.generation, ctx = this.context;
    if (!ctx) return false;
    try {
      if (url.startsWith("/")) this.preload(url);
      const buffer = await this.decode(url);
      if (token !== this.generation) return false;
      const source = this.voice = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.analyser!);
      source.start(ctx.currentTime + delay);
      return true;
    } catch { return false; }
  }

  private envelope(delay: number, duration: number, volume: number, attack: number) {
    const ctx = this.context!, gain = ctx.createGain(), t = ctx.currentTime + delay;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    gain.connect(this.master!);
    return { ctx, gain, t };
  }

  private burst(delay: number, duration: number, hz: number, level: number, type: BiquadFilterType = "bandpass", attack = 0.002) {
    if (!this.context || this.muted) return;
    const { ctx, gain, t } = this.envelope(delay, duration, level, attack);
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = this.noise!;
    filter.type = type;
    filter.frequency.value = hz;
    source.connect(filter).connect(gain);
    source.start(t, Math.random() * 0.8, duration);
  }

  private strike(hz: number, end: number, duration: number, level: number, delay = 0) {
    if (!this.context || this.muted) return;
    const { ctx, gain, t } = this.envelope(delay, duration, level, 0.002);
    const oscillator = ctx.createOscillator();
    oscillator.frequency.setValueAtTime(hz, t);
    oscillator.frequency.exponentialRampToValueAtTime(end, t + duration);
    oscillator.connect(gain);
    oscillator.start(t);
    oscillator.stop(t + duration);
  }

  stamp() {
    this.strike(147, 41, 0.36, 0.78, 0.08);
    this.burst(0.08, 0.24, 730, 1.5, "lowpass");
    this.strike(510, 264, 0.085, 0.28, 0.089);
    this.burst(0.139, 0.115, 1220, 0.6);
  }
  paper() {
    this.burst(0, 0.36, 2500, 0.4, "bandpass", 0.06);
    this.burst(0.07, 0.22, 900, 0.3, "bandpass", 0.04);
  }
  toggle() {
    this.burst(0, 0.06, 3200, 0.7);
    this.strike(830, 520, 0.08, 0.12, 0.017);
  }
  pencil() {
    for (let i = 0; i < 5; i++) this.burst(i * 0.026, 0.09, 2100 + i * 400, 0.25, "highpass", 0.015);
  }
  needle() {
    for (let i = 0; i < 4; i++) this.strike(1550 - 120 * i, 670, 0.055, 0.08 / (i + 1), 0.025 * i * i);
  }
  tick(seconds: number) {
    const urgent = seconds <= 60;
    this.strike(seconds % 2 ? 1380 : 1110, 530, 0.042, urgent ? 0.093 : 0.035);
    this.burst(0.015, 0.06, 2900, urgent ? 0.18 : 0.08);
    if (urgent) this.strike(1010, 510, 0.04, 0.045, 0.5);
  }
  locomotivePass() {
    if (!this.context || this.muted) return;
    this.burst(0, 3.4, 105, 0.42, "lowpass", 0.48);
    // Paired axle impacts swell and recede under the intercom.
    for (let i = 0; i < 7; i++) {
      const level = 0.13 * Math.sin((i + 1) * Math.PI / 8);
      const delay = i * 0.32;
      this.strike(101, 44, 0.36, level, delay);
      this.strike(93, 41, 0.32, level * 0.76, delay + 0.11);
      this.burst(delay, 0.18, 440, level * 1.6);
      this.burst(delay + 0.11, 0.15, 315, level);
    }
    // Slightly detuned horn pipes dip in pitch as the locomotive passes.
    for (const hz of [218, 274, 329]) {
      const { ctx, gain, t } = this.envelope(0.22, 3.1, 0.035, 0.48);
      const horn = ctx.createOscillator();
      horn.type = "triangle";
      horn.frequency.setValueAtTime(hz, t);
      horn.frequency.setValueAtTime(hz, t + 0.55);
      horn.frequency.linearRampToValueAtTime(hz * 0.93, t + 1.35);
      horn.connect(gain);
      horn.start(t);
      horn.stop(t + 3.1);
    }
  }
  whistle() {
    if (!this.context || this.muted) return;
    this.burst(0, 2.8, 1800, 0.14, "bandpass", 0.18);
    for (const [hz, volume] of [[375, 0.048], [472, 0.025], [560, 0.024], [749, 0.013]]) {
      const ctx = this.context, t = ctx.currentTime, pipe = ctx.createOscillator(), gain = ctx.createGain();
      pipe.frequency.setValueAtTime(hz * 0.92, t);
      pipe.frequency.linearRampToValueAtTime(hz, t + 0.27);
      pipe.frequency.linearRampToValueAtTime(hz * 0.98, t + 1.1);
      pipe.frequency.linearRampToValueAtTime(hz * 0.89, t + 2.1);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.26);
      gain.gain.linearRampToValueAtTime(volume * 0.68, t + 0.92);
      gain.gain.exponentialRampToValueAtTime(0.00001, t + 2.7);
      pipe.connect(gain).connect(this.master!);
      pipe.start(t);
      pipe.stop(t + 2.7);
    }
  }

  dispose() {
    this.stopVoice();
    window.clearInterval(this.thunder);
    void this.context?.close();
    this.context = undefined;
    this.decoded.clear();
  }
}
