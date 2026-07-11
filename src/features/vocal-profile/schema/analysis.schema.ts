import { z } from "zod";

export const VocalAttemptFailureReasonSchema = z.enum([
  "NO_AUDIO_SIGNAL",
  "INPUT_TOO_QUIET",
  "CLIPPING_DETECTED",
  "NO_VOICED_FRAMES",
  "LOW_VOICED_RATIO",
  "PITCH_TOO_FAR_FROM_TARGET",
  "PITCH_TOO_UNSTABLE",
  "INSUFFICIENT_STABLE_DURATION",
  "OCTAVE_ERROR_SUSPECTED",
  "BACKGROUND_NOISE_TOO_HIGH",
  "ANALYSIS_ERROR",
]);

export type VocalAttemptFailureReason = z.infer<
  typeof VocalAttemptFailureReasonSchema
>;

export const VocalAttemptAnalysisSchema = z.object({
  targetNote: z.string().min(1),
  targetMidi: z.number().int().min(0).max(127),

  medianHz: z.number().positive().nullable(),
  medianMidi: z.number().nullable(),

  centsError: z.number().nullable(),
  pitchIqrCents: z.number().nullable(),
  pitchDriftCents: z.number().nullable(),

  voicedRatio: z.number().min(0).max(1),
  stableDurationSeconds: z.number().min(0),

  rmsDb: z.number().nullable(),
  peakDb: z.number().nullable(),
  signalToNoiseRatioDb: z.number().nullable(),

  clippingDetected: z.boolean(),
  octaveErrorSuspected: z.boolean(),

  passed: z.boolean(),
  failureReasons: z.array(VocalAttemptFailureReasonSchema),

  confidence: z.number().min(0).max(1),
});

export type VocalAttemptAnalysis = z.infer<typeof VocalAttemptAnalysisSchema>;
