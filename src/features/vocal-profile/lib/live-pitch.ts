import { hzToMidi, hzToNearestMidi } from "./frequency";
import { midiToNoteName } from "./notes";

export type LivePitchFrame = {
  hz: number | null;
  midi: number | null;
  note: string | null;
  cents: number | null;
  rms: number;
  clarity: number;
};

/**
 * Simplified YIN-style pitch estimate for live UI feedback.
 * Final grading still uses Praat.
 */
export function detectPitchAutocorrelation(
  buffer: Float32Array,
  sampleRate: number,
  options?: { minHz?: number; maxHz?: number },
): LivePitchFrame {
  const minHz = options?.minHz ?? 70;
  const maxHz = options?.maxHz ?? 900;

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const v = buffer[i];
    sumSq += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sumSq / buffer.length);

  if (rms < 0.01 || peak < 0.02) {
    return { hz: null, midi: null, note: null, cents: null, rms, clarity: 0 };
  }

  const half = Math.floor(buffer.length / 2);
  const yin = new Float32Array(half);
  yin[0] = 1;

  for (let tau = 1; tau < half; tau += 1) {
    let sum = 0;
    for (let i = 0; i < half; i += 1) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    yin[tau] = sum;
  }

  // Cumulative mean normalized difference
  let running = 0;
  yin[0] = 1;
  for (let tau = 1; tau < half; tau += 1) {
    running += yin[tau];
    yin[tau] = running > 0 ? (yin[tau] * tau) / running : 1;
  }

  const minLag = Math.floor(sampleRate / maxHz);
  const maxLag = Math.min(Math.floor(sampleRate / minHz), half - 1);
  const threshold = 0.15;

  let tauEstimate = -1;
  for (let tau = minLag; tau < maxLag; tau += 1) {
    if (yin[tau] < threshold) {
      while (tau + 1 < maxLag && yin[tau + 1] < yin[tau]) {
        tau += 1;
      }
      tauEstimate = tau;
      break;
    }
  }

  if (tauEstimate < 0) {
    // Fallback: absolute minimum in range
    let best = 1;
    for (let tau = minLag; tau <= maxLag; tau += 1) {
      if (yin[tau] < best) {
        best = yin[tau];
        tauEstimate = tau;
      }
    }
    if (best > 0.4 || tauEstimate < 0) {
      return {
        hz: null,
        midi: null,
        note: null,
        cents: null,
        rms,
        clarity: 0,
      };
    }
  }

  const x0 = tauEstimate > 0 ? yin[tauEstimate - 1] : yin[tauEstimate];
  const x1 = yin[tauEstimate];
  const x2 =
    tauEstimate + 1 < yin.length ? yin[tauEstimate + 1] : yin[tauEstimate];
  const denom = 2 * (2 * x1 - x0 - x2);
  const shift = Math.abs(denom) > 1e-9 ? (x0 - x2) / denom : 0;
  const refined = tauEstimate + Math.max(-1, Math.min(1, shift));
  const hz = sampleRate / refined;
  const clarity = Math.max(0, Math.min(1, 1 - x1));

  if (!(hz >= minHz && hz <= maxHz) || !Number.isFinite(hz)) {
    return { hz: null, midi: null, note: null, cents: null, rms, clarity };
  }

  const midiFloat = hzToMidi(hz);
  const nearest = hzToNearestMidi(hz);
  const cents = (midiFloat - nearest) * 100;

  return {
    hz,
    midi: nearest,
    note: midiToNoteName(nearest),
    cents,
    rms,
    clarity,
  };
}
