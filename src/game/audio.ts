import type { GameStatus } from './sirAI';

export type ClassroomSoundEffect = 'caught' | 'writing' | 'success';

export function getSoundEffectForStatusTransition(
  prevStatus: GameStatus,
  nextStatus: GameStatus
): ClassroomSoundEffect | null {
  if (prevStatus === nextStatus) return null;
  if (nextStatus === 'caught' || nextStatus === 'timeout') return 'caught';
  if (nextStatus === 'won') return 'success';
  if (nextStatus === 'playing') return 'writing';
  return null;
}

export class ClassroomAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.75;
  private chalkAccum = 0;
  private penAccum = 0;
  private heartbeatAccum = 0;
  private snoreAccum = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.75));
    this.syncMasterGain();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncMasterGain();
    return this.muted;
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.025);
  }

  private routeAudio(ctx: AudioContext, node: AudioNode): void {
    if (this.masterGain && this.masterGain.context === ctx) node.connect(this.masterGain);
    else node.connect(ctx.destination);
  }

  public unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
    }
    return this.ctx;
  }

  private withRunningContext(fn: (ctx: AudioContext) => void): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'running') {
      fn(ctx);
    } else if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (!this.muted && ctx.state === 'running') {
            fn(ctx);
          }
        })
        .catch(() => {});
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public updateContinuous(
    dt: number,
    opts: {
      isPlaying: boolean;
      sirWriting: boolean;
      sirSleeping?: boolean;
      sleepDepth?: 'drowsy_start' | 'deep_sleep';
      playerWriting: boolean;
      writeIntensity?: number;
      progress: number;
      isHigherMath?: boolean;
    }
  ): void {
    if (this.muted || !opts.isPlaying) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    // Rhythmic snoring pulses while Sir is sleeping at the front (soft doze -> deep snore)
    if (opts.sirSleeping) {
      const isDrowsy = opts.sleepDepth === 'drowsy_start';
      const snoreInterval = isDrowsy ? 1.48 : 1.16;
      this.snoreAccum += dt;
      if (this.snoreAccum >= snoreInterval) {
        this.snoreAccum = 0;
        this.playSnorePulse(isDrowsy ? 0.42 : 1.0);
      }
    } else {
      this.snoreAccum = 0.85;
    }

    // Chalk scribbling sound when Sir writes on the board
    if (opts.sirWriting) {
      this.chalkAccum += dt;
      if (this.chalkAccum >= 0.095) {
        this.chalkAccum = 0;
        this.playChalkTap();
      }
    } else {
      this.chalkAccum = 0.06;
    }

    // Fast pencil scribbling sound when player is writing (intensity scales with hold/noise)
    if (opts.playerWriting) {
      const intensity = Math.max(0.6, Math.min(1.4, opts.writeIntensity ?? 1.0));
      const penInterval = Math.max(0.036, 0.066 - intensity * 0.016);
      this.penAccum += dt;
      if (this.penAccum >= penInterval) {
        this.penAccum = 0;
        this.playPenScratch(0, 0.048 + intensity * 0.022);
      }
    } else {
      this.penAccum = 0.03;
    }

    // Heartbeat tension sound above 80% progress (and earlier/faster during Higher Math!)
    const beatThreshold = opts.isHigherMath ? 65 : 80;
    if (opts.progress >= beatThreshold) {
      const span = 100 - beatThreshold;
      const intensity = Math.min(1, (opts.progress - beatThreshold) / span);
      const baseInterval = opts.isHigherMath ? 0.56 : 0.72;
      const interval = baseInterval - intensity * 0.28;
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= interval) {
        this.heartbeatAccum = 0;
        this.playHeartbeat(0.18 + intensity * 0.18);
      }
    } else {
      this.heartbeatAccum = 0.4;
    }
  }

  private playSnorePulse(depthScale = 1.0): void {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const s = Math.max(0.35, Math.min(1.15, depthScale));

    // Soft rhythmic inhale rumble
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(84, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.42);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.42);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.065 * s, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.045 * s, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    osc.connect(lp);
    lp.connect(gain);
    this.routeAudio(ctx, gain);
    osc.start(now);
    osc.stop(now + 0.46);

    // Filtered breath exhale
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(360, now + 0.08);
      bp.frequency.exponentialRampToValueAtTime(240, now + 0.46);
      bp.Q.value = 1.6;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now + 0.08);
      nGain.gain.exponentialRampToValueAtTime(0.04 * s, now + 0.18);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

      src.connect(bp);
      bp.connect(nGain);
      this.routeAudio(ctx, nGain);
      src.start(now + 0.08, 0, 0.42);
    }
  }

  public playDrowsySnort(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(124, now);
      osc.frequency.exponentialRampToValueAtTime(168, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.18);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.095, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

      osc.connect(lp);
      lp.connect(gain);
      this.routeAudio(ctx, gain);
      osc.start(now);
      osc.stop(now + 0.22);

      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(620, now);
        bp.Q.value = 2.4;

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.0001, now);
        nGain.gain.exponentialRampToValueAtTime(0.055, now + 0.025);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

        src.connect(bp);
        bp.connect(nGain);
        this.routeAudio(ctx, nGain);
        src.start(now, 0, 0.18);
      }
    });
  }

  public playWakeUp(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;

      // Wooden chair / podium creak
      const creakOsc = ctx.createOscillator();
      const creakFilter = ctx.createBiquadFilter();
      const creakGain = ctx.createGain();
      creakOsc.type = 'sawtooth';
      creakOsc.frequency.setValueAtTime(145, now);
      creakOsc.frequency.exponentialRampToValueAtTime(220, now + 0.11);
      creakOsc.frequency.exponentialRampToValueAtTime(118, now + 0.22);

      creakFilter.type = 'bandpass';
      creakFilter.frequency.setValueAtTime(480, now);
      creakFilter.Q.value = 3.0;

      creakGain.gain.setValueAtTime(0.0001, now);
      creakGain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
      creakGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      creakOsc.connect(creakFilter);
      creakFilter.connect(creakGain);
      this.routeAudio(ctx, creakGain);
      creakOsc.start(now);
      creakOsc.stop(now + 0.26);

      // Startled teacher "Hm?!" groan / throat clear
      const groanOsc = ctx.createOscillator();
      const groanGain = ctx.createGain();
      groanOsc.type = 'triangle';
      groanOsc.frequency.setValueAtTime(155, now + 0.04);
      groanOsc.frequency.exponentialRampToValueAtTime(245, now + 0.18);

      groanGain.gain.setValueAtTime(0.0001, now + 0.04);
      groanGain.gain.exponentialRampToValueAtTime(0.12, now + 0.065);
      groanGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      groanOsc.connect(groanGain);
      this.routeAudio(ctx, groanGain);
      groanOsc.start(now + 0.04);
      groanOsc.stop(now + 0.24);
    });
  }

  private playChalkTap(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600 + Math.random() * 1400;
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    src.connect(filter);
    filter.connect(gain);
    this.routeAudio(this.ctx, gain);
    src.start(now, Math.random() * 0.3, 0.06);
  }

  private playPenScratch(offset = 0, gainPeak = 0.065): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const startAt = this.ctx.currentTime + offset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 3600 + Math.random() * 1400;
    bandpass.Q.value = 2.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startAt + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.042);

    src.connect(bandpass);
    bandpass.connect(gain);
    this.routeAudio(this.ctx, gain);
    src.start(startAt, Math.random() * 0.35, 0.046);
  }

  private playHeartbeat(volume: number): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const beat = (offset: number, freq: number, amp: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(32, now + offset + 0.14);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(amp, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);

      osc.connect(gain);
      this.routeAudio(this.ctx, gain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    };

    beat(0, 74, volume);
    beat(0.15, 62, volume * 0.72);
  }

  public playEffect(effect: ClassroomSoundEffect): void {
    switch (effect) {
      case 'caught':
        this.playCaught();
        break;
      case 'writing':
        this.playWriting();
        break;
      case 'success':
        this.playSuccess();
        break;
    }
  }

  public playWriting(): void {
    this.withRunningContext(() => {
      // Three rapid pencil-on-paper scratch strokes
      this.playPenScratch(0, 0.075);
      this.playPenScratch(0.055, 0.085);
      this.playPenScratch(0.11, 0.065);
    });
  }

  public playCaught(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const pulseOffsets = [0, 0.19];

      pulseOffsets.forEach((offset, idx) => {
        const t = now + offset;
        const dur = idx === 0 ? 0.15 : 0.32;
        const baseFreqs = [164, 173];

        baseFreqs.forEach((f) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, t);
          osc.frequency.exponentialRampToValueAtTime(f * 0.74, t + dur);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1950, t);
          filter.frequency.exponentialRampToValueAtTime(750, t + dur);

          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
          gain.gain.setValueAtTime(0.14, t + dur * 0.65);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

          osc.connect(filter);
          filter.connect(gain);
          this.routeAudio(ctx, gain);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        });
      });
    });
  }

  public playSuccess(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      // Resonant metallic school/desk bell: two crisp rings (*ring-ring!*)
      const strikes = [0, 0.19];
      const partials = [
        { freq: 932.33, amp: 0.14, decay: 0.75 },
        { freq: 1864.66, amp: 0.08, decay: 0.55 },
        { freq: 2637.02, amp: 0.055, decay: 0.42 },
        { freq: 3520.0, amp: 0.035, decay: 0.3 },
      ];

      strikes.forEach((strikeOffset) => {
        const t = now + strikeOffset;
        partials.forEach((p) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(p.freq, t);

          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(p.amp, t + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + p.decay);

          osc.connect(gain);
          this.routeAudio(ctx, gain);
          osc.start(t);
          osc.stop(t + p.decay + 0.03);
        });
      });
    });
  }

  public playCloseCallBonus(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const notes = [783.99, 1174.66];
      notes.forEach((freq, i) => {
        const t = now + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.14, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

        osc.connect(gain);
        this.routeAudio(ctx, gain);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    });
  }

  public playPaperWhoosh(): void {
    this.withRunningContext((ctx) => {
      if (!this.noiseBuffer) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(700, now + 0.34);
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.085, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

      src.connect(filter);
      filter.connect(gain);
      this.routeAudio(ctx, gain);
      src.start(now, 0, 0.38);
    });
  }

  public playPageFlip(): void {
    this.withRunningContext((ctx) => {
      if (!this.noiseBuffer) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1750, now);
      filter.frequency.exponentialRampToValueAtTime(2950, now + 0.07);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.16);
      filter.Q.value = 1.9;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

      src.connect(filter);
      filter.connect(gain);
      this.routeAudio(ctx, gain);
      src.start(now, 0.05, 0.18);
    });
  }

  public playUnlockChime(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const freqs = [587.33, 880, 1174.66];
      freqs.forEach((f, idx) => {
        const t = now + idx * 0.07;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);

        osc.connect(gain);
        this.routeAudio(ctx, gain);
        osc.start(t);
        osc.stop(t + 0.32);
      });
    });
  }

  public playWarningTick(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.09);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

      osc.connect(gain);
      this.routeAudio(ctx, gain);
      osc.start(now);
      osc.stop(now + 0.12);
    });
  }

  public playTurnSting(intense = false): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      const base = intense ? 520 : 410;
      osc1.frequency.setValueAtTime(base, now);
      osc1.frequency.exponentialRampToValueAtTime(base * 0.65, now + 0.24);

      osc2.frequency.setValueAtTime(base * 1.498, now);
      osc2.frequency.exponentialRampToValueAtTime(base * 0.94, now + 0.24);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(450, now + 0.25);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(intense ? 0.15 : 0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      this.routeAudio(ctx, gain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.27);
      osc2.stop(now + 0.27);
    });
  }

  public playCalculationSlip(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const tones = [
        { start: 640, end: 185, delay: 0 },
        { start: 495, end: 140, delay: 0.08 },
      ];
      tones.forEach(({ start, end, delay }) => {
        const t = now + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(start, t);
        osc.frequency.exponentialRampToValueAtTime(end, t + 0.24);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2100, t);
        filter.frequency.exponentialRampToValueAtTime(420, t + 0.25);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.17, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);

        osc.connect(filter);
        filter.connect(gain);
        this.routeAudio(ctx, gain);
        osc.start(t);
        osc.stop(t + 0.28);
      });
    });
  }

  public playDoorOpen(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      // Latch click
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(420, now);
      clickOsc.frequency.exponentialRampToValueAtTime(140, now + 0.06);
      clickGain.gain.setValueAtTime(0.0001, now);
      clickGain.gain.exponentialRampToValueAtTime(0.14, now + 0.008);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      clickOsc.connect(clickGain);
      this.routeAudio(ctx, clickGain);
      clickOsc.start(now);
      clickOsc.stop(now + 0.08);

      // Door swing whoosh
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(280, now + 0.05);
        filter.frequency.exponentialRampToValueAtTime(640, now + 0.35);
        filter.Q.value = 2.0;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.11, now + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

        src.connect(filter);
        filter.connect(gain);
        this.routeAudio(ctx, gain);
        src.start(now + 0.05, 0, 0.4);
      }
    });
  }

  public playDoorClose(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(145, now);
      thud.frequency.exponentialRampToValueAtTime(58, now + 0.2);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      thud.connect(thudGain);
      this.routeAudio(ctx, thudGain);
      thud.start(now);
      thud.stop(now + 0.29);

      const latch = ctx.createOscillator();
      const latchGain = ctx.createGain();
      latch.type = 'triangle';
      latch.frequency.setValueAtTime(520, now + 0.1);
      latch.frequency.exponentialRampToValueAtTime(185, now + 0.18);
      latchGain.gain.setValueAtTime(0.0001, now + 0.1);
      latchGain.gain.exponentialRampToValueAtTime(0.075, now + 0.112);
      latchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
      latch.connect(latchGain);
      this.routeAudio(ctx, latchGain);
      latch.start(now + 0.1);
      latch.stop(now + 0.24);
    });
  }

  public playFootstep(sprint = false): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(sprint ? 125 : 95, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(sprint ? 0.1 : 0.06, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      osc.connect(gain);
      this.routeAudio(ctx, gain);
      osc.start(now);
      osc.stop(now + 0.09);
    });
  }

  public playStoryBeatCue(tense = false): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(tense ? 330 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(tense ? 240 : 660, now + 0.11);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(gain);
      this.routeAudio(ctx, gain);
      osc.start(now);
      osc.stop(now + 0.14);

      if (tense) {
        this.playHeartbeat(0.14);
      }
    });
  }

  public playBuzzer(): void {
    this.playCaught();
  }

  public playTimeoutBell(): void {
    this.withRunningContext((ctx) => {
      const now = ctx.currentTime;
      // Mechanical school bell: rapid clapper strikes with bright metallic partials
      const strikes = 10;
      const interval = 0.068;
      const partials = [
        { freq: 1180, amp: 0.11 },
        { freq: 2360, amp: 0.075 },
        { freq: 3540, amp: 0.045 },
      ];

      for (let s = 0; s < strikes; s++) {
        const t = now + s * interval;
        const fade = 1 - (s / strikes) * 0.35;
        for (const p of partials) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(p.freq, t);

          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.exponentialRampToValueAtTime(p.amp * fade, t + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

          osc.connect(gain);
          this.routeAudio(ctx, gain);
          osc.start(t);
          osc.stop(t + 0.12);
        }
      }
    });
  }

  public playVictoryChime(): void {
    this.playSuccess();
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
