// Dev-only audio measurements, loaded by the test scripts with a dynamic
// import on a lab page. Nothing imports this module, so it never ships.
//
// Everything renders offline at 48 kHz through the same engine and track the
// pages use, so it measures the real mix, not a copy of it.

import { site } from '../../content/site';
import { AudioEngine } from '../../audio/engine';
import { SynthSource } from '../../audio/synthSource';

const RATE = 48000;

/** BS.1770 K-weighting at 48 kHz, then integrated loudness with the standard gates. */
function lufs(x: Float32Array, from: number, to: number) {
  const a = Math.floor(from * RATE);
  const b = Math.min(x.length, Math.floor(to * RATE));
  const y = new Float64Array(b - a);
  const stages = [
    { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] },
    { b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621] },
  ];
  for (let i = 0; i < y.length; i++) y[i] = x[a + i];
  for (const s of stages) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) {
      const x0 = y[i];
      const out = s.b[0] * x0 + s.b[1] * x1 + s.b[2] * x2 - s.a[0] * y1 - s.a[1] * y2;
      x2 = x1; x1 = x0; y2 = y1; y1 = out;
      y[i] = out;
    }
  }
  const block = 0.4 * RATE;
  const hop = 0.1 * RATE;
  const blocks: number[] = [];
  for (let i = 0; i + block <= y.length; i += hop) {
    let sum = 0;
    for (let k = i; k < i + block; k++) sum += y[k] * y[k];
    blocks.push(sum / block);
  }
  const loud = (ms: number) => -0.691 + 10 * Math.log10(ms);
  const abs = blocks.filter((ms) => loud(ms) > -70);
  const mean = (v: number[]) => v.reduce((s, n) => s + n, 0) / Math.max(1, v.length);
  const rel = loud(mean(abs)) - 10;
  return loud(mean(abs.filter((ms) => loud(ms) > rel)));
}

function rmsDb(x: Float32Array, from: number, to: number) {
  let sum = 0;
  const a = Math.floor(from * RATE);
  const b = Math.min(x.length, Math.floor(to * RATE));
  for (let i = a; i < b; i++) sum += x[i] * x[i];
  return 10 * Math.log10(sum / (b - a));
}

function peaks(x: Float32Array, from = 0, to = x.length / RATE) {
  let peak = 0;
  let over = 0;
  for (let i = Math.floor(from * RATE); i < Math.min(x.length, to * RATE); i++) {
    const v = Math.abs(x[i]);
    if (v > peak) peak = v;
    if (v >= 1) over++;
  }
  return { peak, peakDbfs: 20 * Math.log10(peak), samplesAtOrOver1: over };
}

/** Envelope (RMS over 5 ms) of the signal above `hz`, one value per ms. */
function highEnvelope(x: Float32Array, hz: number) {
  // Two cascaded one-pole high-passes: enough to keep the kick and bass out.
  const c = Math.exp((-2 * Math.PI * hz) / RATE);
  const y = new Float32Array(x.length);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? x : y.slice();
    let px = 0, py = 0;
    for (let i = 0; i < src.length; i++) {
      py = c * (py + src[i] - px);
      px = src[i];
      y[i] = py;
    }
  }
  const win = 0.005 * RATE;
  const env: number[] = [];
  for (let i = 0; i + win <= y.length; i += RATE / 1000) {
    let sum = 0;
    for (let k = i; k < i + win; k++) sum += y[k] * y[k];
    env.push(Math.sqrt(sum / win));
  }
  return env;
}

interface Run {
  seconds: number;
  volume: number;
  /** Seconds into the run to press the party door, or null to stay in the hall. */
  dropAt: number | null;
  near: number;
}

async function render({ seconds, volume, dropAt, near }: Run) {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
  const engine = new AudioEngine(ctx, new SynthSource());
  engine.setVolume(volume);
  engine.start();
  engine.setHallway(near);
  // No real-time scheduler offline: schedule the whole run up front.
  engine.pump(seconds);
  let hit = 0;
  if (dropAt !== null) {
    void ctx.suspend(dropAt).then(() => {
      hit = engine.drop(0.95, site.sections[0].mix);
      void ctx.resume();
    });
  }
  const buffer = await ctx.startRendering();
  return { x: buffer.getChannelData(0), hit, t0: engine.t0, beat: engine.beatLength };
}

export async function measureAudio() {
  const DROP = 6;
  const hall = await render({ seconds: 14, volume: 0.7, dropAt: null, near: 1 });
  const hallFar = await render({ seconds: 14, volume: 0.7, dropAt: null, near: 0 });
  const party = await render({ seconds: DROP + 12, volume: 0.7, dropAt: DROP, near: 1 });
  const loud = await render({ seconds: DROP + 12, volume: 1, dropAt: DROP, near: 1 });

  const after = [party.hit + 1, party.hit + 10.5] as const;
  const hallLufs = lufs(hall.x, 2, 14);
  const partyLufs = lufs(party.x, ...after);

  // Where the drop lands: the hats and clap only come in with the full mix,
  // so the high band shows when it arrives.
  const env = highEnvelope(party.x, 3000);
  const hitMs = Math.round(party.hit * 1000);
  const settled = env.slice(hitMs + 500, hitMs + 2500).sort((a, b) => a - b);
  const median = settled[Math.floor(settled.length / 2)];
  const smooth = (i: number) => (env[i - 2] + env[i - 1] + env[i] + env[i + 1] + env[i + 2]) / 5;
  let landMs = -1;
  for (let i = hitMs - 400; i < hitMs + 400; i++) {
    if (smooth(i) >= median * 0.5) {
      landMs = i;
      break;
    }
  }
  // And the full-band level: the room gain jumps at the hit.
  const levelAt = (t: number) => rmsDb(party.x, t - 0.0025, t + 0.0025);
  const half = party.beat / 2;
  const before = rmsDb(party.x, party.hit - half - 0.4, party.hit - half - 0.02);
  const gap = rmsDb(party.x, party.hit - half + 0.04, party.hit - 0.012);
  // Clicks: the biggest sample-to-sample step around the cut and the landing,
  // against the biggest step in steady music (kick onsets) after it.
  const maxStep = (x: Float32Array, from: number, to: number) => {
    let m = 0;
    for (let i = Math.floor(from * RATE) + 1; i < Math.floor(to * RATE); i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]));
    return m;
  };
  const stepCut = maxStep(party.x, party.hit - half - 0.05, party.hit - 0.012);
  const stepLand = maxStep(party.x, party.hit - 0.012, party.hit + 0.1);
  const stepMusic = maxStep(party.x, party.hit + 1, party.hit + 9);
  // High band (>3 kHz) at the cut, against the hats in steady music: a click would spike it.
  const cutMs = Math.round((party.hit - half) * 1000);
  const hfCut = Math.max(...env.slice(cutMs - 10, cutMs + 60));
  const hfMusic = Math.max(...env.slice(hitMs + 1000, hitMs + 9000));
  // Onset on a downbeat: first ms the (full-band) envelope reaches half its peak
  // in the 60 ms after the beat. The drop's downbeat against the same downbeat
  // one, two and three bars later, when the music is steady.
  const full = highEnvelope(party.x, 20);
  const onset = (beatMs: number) => {
    const sm = (i: number) => (full[i - 1] + full[i] + full[i + 1]) / 3;
    let peak = 0;
    for (let i = beatMs; i < beatMs + 60; i++) peak = Math.max(peak, sm(i));
    for (let i = beatMs - 20; i < beatMs + 60; i++) if (sm(i) >= peak / 2) return i - beatMs;
    return NaN;
  };
  const barMs = party.beat * 4000;
  const steadyOnsets = [1, 2, 3].map((k) => onset(Math.round(hitMs + k * barMs)));
  const steady = rmsDb(party.x, party.hit + 0.5, party.hit + 2.5);
  let levelMs = -1;
  for (let t = party.hit - 0.1; t < party.hit + 0.3; t += 0.001) {
    if (levelAt(t) >= (before + steady) / 2) {
      levelMs = Math.round(t * 1000);
      break;
    }
  }

  return {
    loudness: {
      hallAtPartyDoorLufs: +hallLufs.toFixed(1),
      hallFarFromDoorLufs: +lufs(hallFar.x, 2, 14).toFixed(1),
      afterDropLufs: +partyLufs.toFixed(1),
      differenceLu: +(partyLufs - hallLufs).toFixed(1),
      hallRmsDb: +rmsDb(hall.x, 2, 14).toFixed(1),
      afterDropRmsDb: +rmsDb(party.x, ...after).toFixed(1),
    },
    clipping: {
      volume07: peaks(party.x),
      volume1: peaks(loud.x),
      volume1DropWindow: peaks(loud.x, loud.hit - 0.5, loud.hit + 1),
    },
    drop: {
      hitOffBeatGridMs: +((((party.hit - party.t0) / party.beat) - Math.round((party.hit - party.t0) / party.beat)) * party.beat * 1000).toFixed(3),
      onsetAtDropMs: onset(hitMs),
      onsetSameDownbeatSteadyMs: steadyOnsets,
      highBandHalfwayVsHitMs: landMs - hitMs,
      fullBandHalfwayVsHitMs: levelMs - hitMs,
      riserLevelDb: +before.toFixed(1),
      gapLevelDb: +gap.toFixed(1),
      maxStepAtCut: +stepCut.toFixed(4),
      maxStepAtLanding: +stepLand.toFixed(4),
      maxStepInMusic: +stepMusic.toFixed(4),
      highBandPeakAtCut: +hfCut.toFixed(4),
      highBandPeakInMusic: +hfMusic.toFixed(4),
      levelAfterDb: +steady.toFixed(1),
    },
  };
}
