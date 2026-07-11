import { z } from "zod";

export const NoteRangeSchema = z
  .object({
    lowestMidi: z.number().int().min(0).max(127),
    highestMidi: z.number().int().min(0).max(127),
    lowestNote: z.string().min(1),
    highestNote: z.string().min(1),
  })
  .refine((range) => range.lowestMidi <= range.highestMidi, {
    message: "lowestMidi must not be higher than highestMidi",
  });

export const OptionalNoteRangeSchema = z.object({
  lowestMidi: z.number().int().min(0).max(127).nullable(),
  highestMidi: z.number().int().min(0).max(127).nullable(),
  lowestNote: z.string().nullable(),
  highestNote: z.string().nullable(),
});

export const SectionRangeSchema = z
  .object({
    preferredMinMidi: z.number().int().min(0).max(127),
    preferredMaxMidi: z.number().int().min(0).max(127),
  })
  .refine((range) => range.preferredMinMidi <= range.preferredMaxMidi, {
    message: "preferredMinMidi must not be higher than preferredMaxMidi",
  });

export const VoiceProfileSchema = z.object({
  schemaVersion: z.literal("1.0"),

  profileId: z.string().min(1),
  displayName: z.string().min(1),
  referenceA4Hz: z.number().positive().default(440),

  ranges: z.object({
    absolute: NoteRangeSchema,
    usable: NoteRangeSchema,
    comfortable: NoteRangeSchema,
  }),

  registers: z.object({
    chest: OptionalNoteRangeSchema,
    mix: OptionalNoteRangeSchema,
    head: OptionalNoteRangeSchema,
    falsetto: OptionalNoteRangeSchema,
    vocalFry: OptionalNoteRangeSchema,
  }),

  sectionPreferences: z.object({
    verse: SectionRangeSchema,
    preChorus: SectionRangeSchema,
    chorus: SectionRangeSchema,
    bridge: SectionRangeSchema,
    maximumPeakMidi: z.number().int().min(0).max(127),
  }),

  measurement: z.object({
    engine: z.enum(["praat", "parselmouth", "manual"]),
    engineVersion: z.string(),
    method: z.string(),
    presetVersion: z.string(),
    measuredAt: z.string().datetime(),
    confidence: z.number().min(0).max(1),
    manuallyEdited: z.boolean().default(false),
  }),
});

export type VoiceProfile = z.infer<typeof VoiceProfileSchema>;
export type NoteRange = z.infer<typeof NoteRangeSchema>;
