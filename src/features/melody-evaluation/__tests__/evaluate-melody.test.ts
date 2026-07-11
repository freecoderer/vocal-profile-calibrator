import { describe, expect, it } from "vitest";
import { evaluateMelody, findBestVocalKey } from "@/features/melody-evaluation";
import type { VoiceProfile } from "@/features/vocal-profile/schema/voice-profile.schema";

const profile: VoiceProfile = {
  schemaVersion: "1.0",
  profileId: "test",
  displayName: "Test",
  referenceA4Hz: 440,
  ranges: {
    absolute: {
      lowestMidi: 48,
      highestMidi: 76,
      lowestNote: "C3",
      highestNote: "E5",
    },
    usable: {
      lowestMidi: 48,
      highestMidi: 72,
      lowestNote: "C3",
      highestNote: "C5",
    },
    comfortable: {
      lowestMidi: 52,
      highestMidi: 67,
      lowestNote: "E3",
      highestNote: "G4",
    },
  },
  registers: {
    chest: {
      lowestMidi: null,
      highestMidi: null,
      lowestNote: null,
      highestNote: null,
    },
    mix: {
      lowestMidi: null,
      highestMidi: null,
      lowestNote: null,
      highestNote: null,
    },
    head: {
      lowestMidi: null,
      highestMidi: null,
      lowestNote: null,
      highestNote: null,
    },
    falsetto: {
      lowestMidi: null,
      highestMidi: null,
      lowestNote: null,
      highestNote: null,
    },
    vocalFry: {
      lowestMidi: null,
      highestMidi: null,
      lowestNote: null,
      highestNote: null,
    },
  },
  sectionPreferences: {
    verse: { preferredMinMidi: 52, preferredMaxMidi: 64 },
    preChorus: { preferredMinMidi: 55, preferredMaxMidi: 67 },
    chorus: { preferredMinMidi: 57, preferredMaxMidi: 67 },
    bridge: { preferredMinMidi: 52, preferredMaxMidi: 70 },
    maximumPeakMidi: 72,
  },
  measurement: {
    engine: "praat",
    engineVersion: "test",
    method: "filtered-autocorrelation",
    presetVersion: "vocal-profile-v1",
    measuredAt: "2026-07-12T00:00:00.000Z",
    confidence: 0.9,
    manuallyEdited: false,
  },
};

describe("evaluateMelody", () => {
  it("flags notes above usable range", () => {
    const result = evaluateMelody(
      [
        {
          midi: 80,
          startBeat: 0,
          durationBeats: 1,
          section: "chorus",
        },
      ],
      profile,
    );
    expect(result.valid).toBe(false);
    expect(result.hardViolations[0]?.type).toBe("ABOVE_USABLE_RANGE");
  });

  it("finds a better transposition for a high phrase", () => {
    const notes = [
      {
        midi: 74,
        startBeat: 0,
        durationBeats: 2,
        section: "chorus" as const,
      },
      {
        midi: 76,
        startBeat: 2,
        durationBeats: 2,
        section: "chorus" as const,
      },
    ];
    const best = findBestVocalKey(notes, profile);
    expect(best.valid).toBe(true);
    expect(best.octaveShift * 12 + best.semitones).not.toBe(0);
  });
});
