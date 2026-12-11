import type { DistrictDressing } from "@apollo/sim-core";

type Sound = DistrictDressing["sound"];

interface Emitter {
  kind: string;
  panner: PannerNode;
  /** Continuous source feeding the panner, if this kind has one. */
  stop?: () => void;
  next: number;
}

/**
 * Procedural soundscape. Everything is synthesised in the browser from filtered noise and
 * simple oscillators: a crowd bed per district, river, crickets at night, and positional
 * sources (hammers, fountains, a mill, a tavern) that pan and fade as the listener moves.
 * It is a stand-in for recorded sound, and the renderer owns it: the simulation knows nothing of it.
 */
export class Soundscape {
  private ctx: AudioContext;
  private master: GainNode;
  private bed: GainNode;
  private murmur: GainNode;
  private river: GainNode;
  private night: GainNode;
  private noise: AudioBuffer;
  private brown: AudioBuffer;
  private emitters: Emitter[] = [];
  private sound: Sound | null = null;
  private timer: ReturnType<typeof setInterval>;
  private busy = 1;
  private light = 1;
  muted = false;

  constructor() {
    this.ctx = new AudioContext();
    const { ctx } = this;
    this.master = new GainNode(ctx, { gain: 0.55 });
    this.master.connect(ctx.destination);
    this.bed = new GainNode(ctx, { gain: 1 });
    this.bed.connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const white = this.noise.getChannelData(0);
    for (let i = 0; i < white.length; i++) white[i] = Math.random() * 2 - 1;
    const brown = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < brown.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      brown[i] = last * 3.5;
    }

    // Crowd murmur: brown noise shaped into the band of speech, slowly swelling.
    this.murmur = new GainNode(ctx, { gain: 0 });
    const m1 = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 420, Q: 0.7 });
    const m2 = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 1100, Q: 1.2 });
    const m2g = new GainNode(ctx, { gain: 0.35 });
    const src = this.loop(this.brown);
    src.connect(m1).connect(this.murmur);
    src.connect(m2).connect(m2g).connect(this.murmur);
    this.swell(this.murmur, 0.13, 0.25);
    this.murmur.connect(this.bed);

    // River: low wash with a slow swell.
    this.river = new GainNode(ctx, { gain: 0 });
    this.loop(this.noise).connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 380 })).connect(this.river);
    this.swell(this.river, 0.21, 0.4);
    this.river.connect(this.bed);

    // Night: crickets and a little wind.
    this.night = new GainNode(ctx, { gain: 0 });
    const cricket = new OscillatorNode(ctx, { type: "sine", frequency: 4300 });
    const chirp = new GainNode(ctx, { gain: 0 });
    const pulse = new OscillatorNode(ctx, { type: "square", frequency: 13 });
    const depth = new GainNode(ctx, { gain: 0.012 });
    pulse.connect(depth).connect(chirp.gain);
    cricket.connect(chirp).connect(this.night);
    cricket.start();
    pulse.start();
    const wind = new GainNode(ctx, { gain: 0.5 });
    this.loop(this.brown).connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 220 })).connect(wind).connect(this.night);
    this.night.connect(this.bed);

    this.timer = setInterval(() => this.tick(), 180);
  }

  private loop(buffer: AudioBuffer): AudioBufferSourceNode {
    const src = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
    src.start(0, Math.random() * buffer.duration);
    return src;
  }

  /** Slow amplitude wobble so beds never sound like a steady hiss. */
  private swell(target: GainNode, hz: number, depth: number) {
    const lfo = new OscillatorNode(this.ctx, { type: "sine", frequency: hz });
    const amount = new GainNode(this.ctx, { gain: 0 });
    lfo.connect(amount).connect(target.gain);
    lfo.start();
    (target as GainNode & { swell?: { amount: GainNode; depth: number } }).swell = { amount, depth };
  }

  private level(target: GainNode, value: number) {
    const t = this.ctx.currentTime;
    target.gain.setTargetAtTime(value, t, 0.8);
    const swell = (target as GainNode & { swell?: { amount: GainNode; depth: number } }).swell;
    swell?.amount.gain.setTargetAtTime(value * swell.depth, t, 0.8);
  }

  resume() {
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.1);
  }

  setDistrict(sound: Sound) {
    for (const e of this.emitters) {
      e.stop?.();
      e.panner.disconnect();
    }
    this.sound = sound;
    this.emitters = sound.emitters.map((e) => {
      const panner = new PannerNode(this.ctx, { panningModel: "equalpower", distanceModel: "inverse", refDistance: 4, maxDistance: 90, rolloffFactor: 1.7, positionX: e.x, positionY: 1.2, positionZ: e.z });
      panner.connect(this.master);
      const emitter: Emitter = { kind: e.kind, panner, next: 0 };
      const steady = (buffer: AudioBuffer, filter: BiquadFilterOptions, gain: number) => {
        const src = this.loop(buffer);
        const g = new GainNode(this.ctx, { gain });
        src.connect(new BiquadFilterNode(this.ctx, filter)).connect(g).connect(panner);
        emitter.stop = () => src.stop();
      };
      if (e.kind === "fountain" || e.kind === "spring") steady(this.noise, { type: "highpass", frequency: 2600 }, 0.16);
      if (e.kind === "water") steady(this.noise, { type: "bandpass", frequency: 700, Q: 0.6 }, 0.3);
      if (e.kind === "mill") steady(this.brown, { type: "lowpass", frequency: 160 }, 1.6);
      if (e.kind === "tavern") steady(this.brown, { type: "bandpass", frequency: 600, Q: 0.9 }, 0.9);
      return emitter;
    });
    this.apply();
  }

  /** Called every frame with where the listener stands and how the day is going. */
  update(x: number, z: number, heading: number, light: number, busy: number) {
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(x, t, 0.05);
      l.positionY.setTargetAtTime(1.65, t, 0.05);
      l.positionZ.setTargetAtTime(z, t, 0.05);
      l.forwardX.setTargetAtTime(Math.sin(heading), t, 0.05);
      l.forwardY.setTargetAtTime(0, t, 0.05);
      l.forwardZ.setTargetAtTime(Math.cos(heading), t, 0.05);
    } else {
      l.setPosition(x, 1.65, z);
      l.setOrientation(Math.sin(heading), 0, Math.cos(heading), 0, 1, 0);
    }
    if (Math.abs(light - this.light) > 0.02 || Math.abs(busy - this.busy) > 0.02) {
      this.light = light;
      this.busy = busy;
      this.apply();
    }
  }

  private apply() {
    const bed = this.sound?.bed;
    this.level(this.murmur, (bed === "subura" ? 0.5 : bed === "docks" ? 0.22 : 0.34) * this.busy);
    this.level(this.river, bed === "docks" ? 0.2 : 0);
    this.level(this.night, 1 - this.light);
  }

  /** A short enveloped burst: the building block of hammers, shouts and clinks. */
  private burst(dest: AudioNode, opts: { freq: number; q: number; dur: number; gain: number; tone?: OscillatorType; sweep?: number }) {
    const { ctx } = this;
    const t = ctx.currentTime;
    const env = new GainNode(ctx, { gain: 0 });
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(opts.gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    env.connect(dest);
    if (opts.tone) {
      const osc = new OscillatorNode(ctx, { type: opts.tone, frequency: opts.freq });
      if (opts.sweep) osc.frequency.exponentialRampToValueAtTime(opts.sweep, t + opts.dur);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + opts.dur + 0.05);
    } else {
      const src = new AudioBufferSourceNode(ctx, { buffer: this.noise });
      src.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: opts.freq, Q: opts.q })).connect(env);
      src.start(t, Math.random() * 1.5, opts.dur + 0.05);
    }
  }

  private tick() {
    if (!this.sound || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const day = this.busy;
    const bed = this.sound.bed;
    // Indistinct voices somewhere in the crowd, to left or right.
    if (Math.random() < (bed === "subura" ? 0.3 : bed === "docks" ? 0.14 : 0.2) * day) {
      const pan = new StereoPannerNode(this.ctx, { pan: Math.random() * 1.6 - 0.8 });
      pan.connect(this.master);
      const f = 500 + Math.random() * 900;
      this.burst(pan, { freq: f, q: 5, dur: 0.18 + Math.random() * 0.3, gain: 0.05 + Math.random() * 0.06 });
      if (Math.random() < 0.5) setTimeout(() => this.burst(pan, { freq: f * 1.2, q: 5, dur: 0.2, gain: 0.05 }), 220);
    }
    // Gulls over the river.
    if (bed === "docks" && this.light > 0.4 && Math.random() < 0.025) {
      const pan = new StereoPannerNode(this.ctx, { pan: -0.6 + Math.random() * 0.5 });
      pan.connect(this.master);
      for (let i = 0; i < 3; i++) setTimeout(() => this.burst(pan, { tone: "sine", freq: 2300, sweep: 1500, q: 1, dur: 0.22, gain: 0.03 }), i * 300);
    }
    for (const e of this.emitters) {
      if (now < e.next) continue;
      if (e.kind === "hammer" && day > 0.3) {
        this.burst(e.panner, { freq: 3200, q: 9, dur: 0.07, gain: 0.9 });
        this.burst(e.panner, { tone: "triangle", freq: 1900, q: 1, dur: 0.05, gain: 0.25 });
        e.next = now + (Math.random() < 0.2 ? 2 + Math.random() * 3 : 0.55 + Math.random() * 0.25);
      } else if (e.kind === "stamping" && day > 0.3) {
        this.burst(e.panner, { tone: "sine", freq: 95, sweep: 60, q: 1, dur: 0.14, gain: 0.9 });
        this.burst(e.panner, { freq: 1400, q: 1, dur: 0.12, gain: 0.12 });
        e.next = now + 0.5;
      } else if (e.kind === "creak") {
        this.burst(e.panner, { tone: "sawtooth", freq: 110, sweep: 80, q: 1, dur: 0.6, gain: 0.12 });
        e.next = now + 3 + Math.random() * 6;
      } else if (e.kind === "tavern" && (day > 0.1 || this.light < 0.4)) {
        this.burst(e.panner, { tone: "sine", freq: 2400 + Math.random() * 900, q: 1, dur: 0.12, gain: 0.2 });
        e.next = now + 1.5 + Math.random() * 4;
      } else e.next = now + 1;
    }
  }

  dispose() {
    clearInterval(this.timer);
    void this.ctx.close();
  }
}
