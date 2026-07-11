export const MEASUREMENT_TIMING = {
  referenceNoteDurationMs: 1500,
  preparationDelayMs: 800,
  recordingDurationMs: 3000,
  startTrimMs: 300,
  endTrimMs: 300,
  restDurationMs: 1000,
} as const;

/** Original PRD-tight defaults (accuracy-oriented). */
export const STRICT_ANALYSIS_THRESHOLDS = {
  minimumStableDurationSeconds: 1.5,
  minimumVoicedRatio: 0.75,
  maximumAbsoluteCentsError: 35,
  maximumPitchIqrCents: 45,
  maximumPitchDriftCents: 80,
  maximumAttemptsPerNote: 3,
  consecutiveFailedNotesToStop: 2,
} as const;

/**
 * Default for non-perfect-pitch singers: range discovery first.
 * Still requires a sustained, voiced tone near the target — just wider tolerance.
 */
export const LENIENT_ANALYSIS_THRESHOLDS = {
  minimumStableDurationSeconds: 1.0,
  minimumVoicedRatio: 0.55,
  maximumAbsoluteCentsError: 60,
  maximumPitchIqrCents: 70,
  maximumPitchDriftCents: 120,
  maximumAttemptsPerNote: 3,
  consecutiveFailedNotesToStop: 2,
} as const;

export type AnalysisThresholds = {
  minimumStableDurationSeconds: number;
  minimumVoicedRatio: number;
  maximumAbsoluteCentsError: number;
  maximumPitchIqrCents: number;
  maximumPitchDriftCents: number;
  maximumAttemptsPerNote: number;
  consecutiveFailedNotesToStop: number;
};

export type AnalysisPreset = "lenient" | "strict";

export const ANALYSIS_PRESETS: Record<AnalysisPreset, AnalysisThresholds> = {
  lenient: { ...LENIENT_ANALYSIS_THRESHOLDS },
  strict: { ...STRICT_ANALYSIS_THRESHOLDS },
};

/** Product default: lenient (relative pitch / range measurement). */
export const DEFAULT_ANALYSIS_THRESHOLDS = LENIENT_ANALYSIS_THRESHOLDS;

export const SUPPORTED_MIDI_RANGE = {
  lowestMidi: 36, // C2
  highestMidi: 84, // C6
} as const;

export const TRANSPOSITION_SEARCH = {
  minSemitones: -6,
  maxSemitones: 6,
} as const;

/** Live UI: how long to hold a stable pitch before "detected". */
export const LIVE_PITCH_HOLD = {
  holdMs: 1200,
  centsTolerance: 45,
  minRms: 0.02,
} as const;
