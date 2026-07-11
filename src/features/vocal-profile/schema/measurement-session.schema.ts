import { z } from "zod";
import { VocalAttemptAnalysisSchema } from "./analysis.schema";
import { VoiceProfileSchema } from "./voice-profile.schema";

export const VocalModeSchema = z.enum([
  "chest",
  "mix",
  "head",
  "falsetto",
  "vocal_fry",
  "unknown",
]);

export const EffortSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal("pain"),
]);

export const MeasurementDirectionSchema = z.enum([
  "descending",
  "ascending",
  "boundary_retest",
  "manual",
]);

export const SessionStatusSchema = z.enum([
  "setup",
  "measuring_descending",
  "measuring_ascending",
  "retesting_boundaries",
  "review",
  "completed",
  "cancelled",
]);

export const VocalMeasurementAttemptSchema = z.object({
  attemptId: z.string().min(1),
  targetNote: z.string().min(1),
  targetMidi: z.number().int().min(0).max(127),
  direction: MeasurementDirectionSchema,
  attemptNumber: z.number().int().min(1).max(3),

  startedAt: z.string().datetime(),
  audioFilePath: z.string().nullable(),

  analysis: VocalAttemptAnalysisSchema.nullable(),

  userInput: z.object({
    effort: EffortSchema.nullable(),
    vocalMode: VocalModeSchema,
    note: z.string().nullable(),
  }),

  manuallyApproved: z.boolean(),
});

export type VocalMeasurementAttempt = z.infer<
  typeof VocalMeasurementAttemptSchema
>;

export const VocalMeasurementSessionSchema = z.object({
  sessionId: z.string().min(1),
  status: SessionStatusSchema,

  startedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),

  startingNote: z.string().min(1),
  startingMidi: z.number().int().min(0).max(127),

  currentTargetNote: z.string().nullable(),
  currentTargetMidi: z.number().int().min(0).max(127).nullable(),

  microphone: z.object({
    deviceId: z.string().nullable(),
    label: z.string().nullable(),
    sampleRate: z.number().nullable(),
  }),

  attempts: z.array(VocalMeasurementAttemptSchema),

  generatedProfile: VoiceProfileSchema.nullable(),
});

export type VocalMeasurementSession = z.infer<
  typeof VocalMeasurementSessionSchema
>;

/** Top-level RAW export envelope — not a Skill-refined profile. */
export const VocalRawExportSchema = z.object({
  exportKind: z.literal("vocal-measurement-raw"),
  exportVersion: z.literal("1.0"),
  exportedAt: z.string().datetime(),
  displayName: z.string().min(1),
  referenceA4Hz: z.number().positive(),
  session: VocalMeasurementSessionSchema,
});

export type VocalRawExport = z.infer<typeof VocalRawExportSchema>;
