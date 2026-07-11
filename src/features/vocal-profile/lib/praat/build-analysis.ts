import type {
  VocalAttemptAnalysis,
  VocalAttemptFailureReason,
} from "../../schema/analysis.schema";
import type {
  AnalysisThresholds,
} from "../../config/analysis-config";
import {
  DEFAULT_ANALYSIS_THRESHOLDS,
} from "../../config/analysis-config";
import {
  absoluteCentsError,
  centsError,
  hzToMidi,
  midiToHz,
} from "../frequency";
import { midiToNoteName } from "../notes";
import type { PraatTsvRow } from "./parse-tsv";

export type PassThresholds = AnalysisThresholds;

export type BuildAnalysisInput = {
  targetMidi: number;
  targetNote?: string;
  praat: PraatTsvRow;
  referenceA4Hz?: number;
  thresholds?: PassThresholds;
  /**
   * Optional PCM peak amplitude 0–1 from the WAV (preferred for clipping).
   * Praat Intensity dB is not dBFS and is not used for clipping.
   */
  pcmPeakAmplitude?: number | null;
  /** Optional PCM RMS 0–1 for quiet detection. */
  pcmRmsAmplitude?: number | null;
};

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/**
 * If detected pitch is roughly an octave off, flag it.
 * Does not silently rewrite the median.
 */
export function detectOctaveError(
  medianHz: number,
  targetMidi: number,
  referenceA4Hz = 440,
  centsTolerance = 50,
): boolean {
  const targetHz = midiToHz(targetMidi, referenceA4Hz);
  const direct = Math.abs(1200 * Math.log2(medianHz / targetHz));
  if (direct <= centsTolerance) {
    return false;
  }

  const half = Math.abs(1200 * Math.log2(medianHz / (targetHz / 2)));
  const double = Math.abs(1200 * Math.log2(medianHz / (targetHz * 2)));
  return half <= centsTolerance || double <= centsTolerance;
}

export function buildAttemptAnalysis(
  input: BuildAnalysisInput,
): VocalAttemptAnalysis {
  const thresholds = input.thresholds ?? DEFAULT_ANALYSIS_THRESHOLDS;
  const referenceA4Hz = input.referenceA4Hz ?? 440;
  const row = input.praat;
  const targetNote =
    input.targetNote ?? midiToNoteName(input.targetMidi);

  const failureReasons: VocalAttemptFailureReason[] = [];

  if (row.analysisError === 1) {
    failureReasons.push("ANALYSIS_ERROR");
  }
  if (row.analysisError === 2 || row.voicedFrameCount < 1) {
    failureReasons.push("NO_VOICED_FRAMES");
  }

  if (
    input.pcmRmsAmplitude != null &&
    input.pcmRmsAmplitude < 0.01
  ) {
    failureReasons.push("INPUT_TOO_QUIET");
  }
  if (
    input.pcmPeakAmplitude != null &&
    input.pcmPeakAmplitude >= 0.98
  ) {
    failureReasons.push("CLIPPING_DETECTED");
  }

  let medianHz = row.medianHz;
  let medianMidi: number | null = null;
  let cents: number | null = null;
  let octaveErrorSuspected = false;

  if (medianHz != null && medianHz > 0) {
    medianMidi = hzToMidi(medianHz, referenceA4Hz);
    cents = centsError(medianHz, input.targetMidi, referenceA4Hz);
    octaveErrorSuspected = detectOctaveError(
      medianHz,
      input.targetMidi,
      referenceA4Hz,
    );

    if (octaveErrorSuspected) {
      failureReasons.push("OCTAVE_ERROR_SUSPECTED");
    } else if (
      absoluteCentsError(medianHz, input.targetMidi, referenceA4Hz) >
      thresholds.maximumAbsoluteCentsError
    ) {
      failureReasons.push("PITCH_TOO_FAR_FROM_TARGET");
    }
  } else if (!failureReasons.includes("NO_VOICED_FRAMES")) {
    failureReasons.push("NO_VOICED_FRAMES");
  }

  if (row.voicedRatio < thresholds.minimumVoicedRatio) {
    failureReasons.push("LOW_VOICED_RATIO");
  }
  if (
    row.pitchIqrCents != null &&
    row.pitchIqrCents > thresholds.maximumPitchIqrCents
  ) {
    failureReasons.push("PITCH_TOO_UNSTABLE");
  }
  if (
    row.pitchDriftCents != null &&
    row.pitchDriftCents > thresholds.maximumPitchDriftCents
  ) {
    failureReasons.push("PITCH_TOO_UNSTABLE");
  }
  if (row.stableDurationSeconds < thresholds.minimumStableDurationSeconds) {
    failureReasons.push("INSUFFICIENT_STABLE_DURATION");
  }

  const uniqueFailures = [...new Set(failureReasons)];
  const clippingDetected = uniqueFailures.includes("CLIPPING_DETECTED");

  const passed =
    row.stableDurationSeconds >= thresholds.minimumStableDurationSeconds &&
    row.voicedRatio >= thresholds.minimumVoicedRatio &&
    cents != null &&
    Math.abs(cents) <= thresholds.maximumAbsoluteCentsError &&
    (row.pitchIqrCents == null ||
      row.pitchIqrCents <= thresholds.maximumPitchIqrCents) &&
    !clippingDetected &&
    !octaveErrorSuspected &&
    !uniqueFailures.includes("NO_VOICED_FRAMES") &&
    !uniqueFailures.includes("ANALYSIS_ERROR") &&
    !uniqueFailures.includes("INPUT_TOO_QUIET");

  const confidence = clamp01(
    (row.voicedRatio * 0.35 +
      Math.min(1, row.stableDurationSeconds / 2.4) * 0.35 +
      (cents == null ? 0 : Math.max(0, 1 - Math.abs(cents) / 100)) * 0.3) *
      (passed ? 1 : 0.55),
  );

  return {
    targetNote,
    targetMidi: input.targetMidi,
    medianHz,
    medianMidi,
    centsError: cents,
    pitchIqrCents: row.pitchIqrCents,
    pitchDriftCents: row.pitchDriftCents,
    voicedRatio: row.voicedRatio,
    stableDurationSeconds: row.stableDurationSeconds,
    rmsDb: row.rmsDb,
    peakDb: row.peakDb,
    signalToNoiseRatioDb: null,
    clippingDetected,
    octaveErrorSuspected,
    passed,
    failureReasons: uniqueFailures,
    confidence,
  };
}
