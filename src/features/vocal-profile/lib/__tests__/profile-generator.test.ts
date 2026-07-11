import { describe, expect, it } from "vitest";
import { generateVoiceProfile } from "../profile-generator";
import type { NoteOutcome } from "../note-pass";

function outcome(
  partial: Partial<NoteOutcome> & Pick<NoteOutcome, "targetMidi" | "targetNote">,
): NoteOutcome {
  return {
    passed: true,
    attemptCount: 2,
    bestConfidence: 0.85,
    effort: 2,
    vocalMode: "chest",
    pain: false,
    excluded: false,
    ...partial,
  };
}

describe("generateVoiceProfile", () => {
  it("keeps comfortable inside usable inside absolute", () => {
    const outcomes: NoteOutcome[] = [];
    for (let midi = 48; midi <= 72; midi += 1) {
      outcomes.push(
        outcome({
          targetMidi: midi,
          targetNote: `n${midi}`,
          effort: midi >= 52 && midi <= 67 ? 2 : 4,
        }),
      );
    }
    const profile = generateVoiceProfile({
      outcomes,
      displayName: "Test",
    });
    expect(profile.ranges.comfortable.lowestMidi).toBeGreaterThanOrEqual(
      profile.ranges.usable.lowestMidi,
    );
    expect(profile.ranges.comfortable.highestMidi).toBeLessThanOrEqual(
      profile.ranges.usable.highestMidi,
    );
    expect(profile.ranges.usable.lowestMidi).toBeGreaterThanOrEqual(
      profile.ranges.absolute.lowestMidi,
    );
    expect(profile.sectionPreferences.maximumPeakMidi).toBeLessThanOrEqual(
      profile.ranges.usable.highestMidi,
    );
  });
});
