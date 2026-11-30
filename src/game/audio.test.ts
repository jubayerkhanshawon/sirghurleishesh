import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ClassroomAudio,
  getSoundEffectForStatusTransition,
} from './audio';

class MockAudioParam {
  public value = 0;
  public calls: Array<{ method: string; args: unknown[] }> = [];
  setValueAtTime(v: number, t: number) {
    this.value = v;
    this.calls.push({ method: 'setValueAtTime', args: [v, t] });
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.value = v;
    this.calls.push({ method: 'exponentialRampToValueAtTime', args: [v, t] });
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.value = v;
    this.calls.push({ method: 'linearRampToValueAtTime', args: [v, t] });
  }
  setTargetAtTime(v: number, t: number, timeConstant: number) {
    this.value = v;
    this.calls.push({ method: 'setTargetAtTime', args: [v, t, timeConstant] });
  }
}

class MockNode {
  public connected: unknown[] = [];
  connect(target: unknown) {
    this.connected.push(target);
  }
}

class MockOscillator extends MockNode {
  public type = 'sine';
  public frequency = new MockAudioParam();
  public startedAt: number[] = [];
  public stoppedAt: number[] = [];
  start(t = 0) {
    this.startedAt.push(t);
  }
  stop(t = 0) {
    this.stoppedAt.push(t);
  }
}

class MockBufferSource extends MockNode {
  public buffer: unknown = null;
  public startedArgs: number[][] = [];
  start(when = 0, offset = 0, duration = 0) {
    this.startedArgs.push([when, offset, duration]);
  }
}

class MockGain extends MockNode {
  public gain = new MockAudioParam();
}

class MockFilter extends MockNode {
  public type = 'lowpass';
  public frequency = new MockAudioParam();
  public Q = new MockAudioParam();
}

class MockAudioContext {
  public state: 'suspended' | 'running' | 'closed' = 'running';
  public currentTime = 1.0;
  public sampleRate = 44100;
  public destination = {};
  public oscillators: MockOscillator[] = [];
  public bufferSources: MockBufferSource[] = [];
  public filters: MockFilter[] = [];
  public gains: MockGain[] = [];

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
  createBuffer(_channels: number, length: number) {
    const channel = new Float32Array(length);
    return { getChannelData: () => channel };
  }
  createOscillator() {
    const osc = new MockOscillator();
    this.oscillators.push(osc);
    return osc;
  }
  createBufferSource() {
    const src = new MockBufferSource();
    this.bufferSources.push(src);
    return src;
  }
  createGain() {
    const g = new MockGain();
    this.gains.push(g);
    return g;
  }
  createBiquadFilter() {
    const f = new MockFilter();
    this.filters.push(f);
    return f;
  }
}

test('getSoundEffectForStatusTransition maps status transitions to distinct SFX', () => {
  assert.equal(getSoundEffectForStatusTransition('title', 'playing'), 'writing');
  assert.equal(getSoundEffectForStatusTransition('paused', 'playing'), 'writing');
  assert.equal(getSoundEffectForStatusTransition('caught', 'playing'), 'writing');
  assert.equal(getSoundEffectForStatusTransition('playing', 'caught'), 'caught');
  assert.equal(getSoundEffectForStatusTransition('playing', 'timeout'), 'caught');
  assert.equal(getSoundEffectForStatusTransition('playing', 'won'), 'success');
  assert.equal(getSoundEffectForStatusTransition('playing', 'paused'), null);
  assert.equal(getSoundEffectForStatusTransition('playing', 'title'), null);
  assert.equal(getSoundEffectForStatusTransition('playing', 'playing'), null);
});

test('ClassroomAudio synthesizes distinct caught (buzz), writing (pencil), and success (bell) effects', () => {
  const createdContexts: MockAudioContext[] = [];
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;

  class TrackedMockAudioContext extends MockAudioContext {
    constructor() {
      super();
      createdContexts.push(this);
    }
  }

  (globalThis as unknown as { window: unknown }).window = {
    AudioContext: TrackedMockAudioContext,
  };

  try {
    const audio = new ClassroomAudio();
    audio.unlock();
    assert.equal(createdContexts.length, 1);
    const ctx = createdContexts[0];

    // 'writing' -> filtered noise pencil strokes
    audio.playEffect('writing');
    assert.equal(ctx.bufferSources.length, 3);
    assert.ok(ctx.filters.some((f) => f.type === 'bandpass'));

    // 'caught' -> sharp sawtooth buzz oscillators
    const oscBeforeCaught = ctx.oscillators.length;
    audio.playEffect('caught');
    const caughtOscs = ctx.oscillators.slice(oscBeforeCaught);
    assert.equal(caughtOscs.length, 4);
    assert.ok(caughtOscs.every((o) => o.type === 'sawtooth'));

    // 'success' -> resonant metallic bell partials (two strikes x 4 partials)
    const oscBeforeSuccess = ctx.oscillators.length;
    audio.playEffect('success');
    const bellOscs = ctx.oscillators.slice(oscBeforeSuccess);
    assert.equal(bellOscs.length, 8);
    assert.ok(bellOscs.every((o) => o.type === 'sine'));

    // Close Call bonus reward chime
    const oscBeforeBonus = ctx.oscillators.length;
    audio.playCloseCallBonus();
    const bonusOscs = ctx.oscillators.slice(oscBeforeBonus);
    assert.equal(bonusOscs.length, 2);
    assert.ok(bonusOscs.every((o) => o.type === 'triangle'));

    // Sleeping Sir snoring pulses via updateContinuous
    const oscBeforeSnore = ctx.oscillators.length;
    const bufBeforeSnore = ctx.bufferSources.length;
    audio.updateContinuous(0.7, {
      isPlaying: true,
      sirWriting: false,
      sirSleeping: true,
      playerWriting: false,
      progress: 10,
    });
    audio.updateContinuous(0.7, {
      isPlaying: true,
      sirWriting: false,
      sirSleeping: true,
      playerWriting: false,
      progress: 10,
    });
    assert.ok(ctx.oscillators.length > oscBeforeSnore);
    assert.ok(ctx.bufferSources.length > bufBeforeSnore);

    // Drowsy snort & sudden wake-up SFX
    const oscBeforeSnort = ctx.oscillators.length;
    audio.playDrowsySnort();
    assert.equal(ctx.oscillators.length - oscBeforeSnort, 1);

    const oscBeforeWake = ctx.oscillators.length;
    audio.playWakeUp();
    assert.equal(ctx.oscillators.length - oscBeforeWake, 2);

    // Timeout school bell rings rapid metallic strikes
    const oscBeforeTimeoutBell = ctx.oscillators.length;
    audio.playTimeoutBell();
    assert.ok(ctx.oscillators.length - oscBeforeTimeoutBell >= 20);

    // Muted audio suppresses all effects
    const totalOscBeforeMute = ctx.oscillators.length;
    const totalBufBeforeMute = ctx.bufferSources.length;
    audio.setMuted(true);
    audio.playEffect('caught');
    audio.playEffect('writing');
    audio.playEffect('success');
    audio.playDrowsySnort();
    audio.playWakeUp();
    audio.playTimeoutBell();
    assert.equal(ctx.oscillators.length, totalOscBeforeMute);
    assert.equal(ctx.bufferSources.length, totalBufBeforeMute);

    audio.dispose();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window: unknown }).window = prevWindow;
    }
  }
});
