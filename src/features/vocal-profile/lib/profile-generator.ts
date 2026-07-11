import type { NoteOutcome } from "./note-pass";
import { midiToNoteName } from "./notes";
import type { NoteRange } from "../schema/voice-profile.schema";
import type { VoiceProfile } from "../schema/voice-profile.schema";

function emptyRegisters() {
  const empty = {
    lowestMidi: null,
    highestMidi: null,
    lowestNote: null,
    highestNote: null,
  };
  return {
    chest: { ...empty },
    mix: { ...empty },
    head: { ...empty },
    falsetto: { ...empty },
    vocalFry: { ...empty },
  };
}

function toRange(low: number, high: number): NoteRange {
  return {
    lowestMidi: low,
    highestMidi: high,
    lowestNote: midiToNoteName(low),
    highestNote: midiToNoteName(high),
  };
}

function longestContinuous(midis: number[]): [number, number] | null {
  if (midis.length === 0) return null;
  const sorted = [...new Set(midis)].sort((a, b) => a - b);
  let bestStart = sorted[0];
  let bestEnd = sorted[0];
  let runStart = sorted[0];
  let runEnd = sorted[0];

  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === runEnd + 1) {
      runEnd = sorted[i];
    } else {
      if (runEnd - runStart >= bestEnd - bestStart) {
        bestStart = runStart;
        bestEnd = runEnd;
      }
      runStart = sorted[i];
      runEnd = sorted[i];
    }
  }
  if (runEnd - runStart >= bestEnd - bestStart) {
    bestStart = runStart;
    bestEnd = runEnd;
  }
  return [bestStart, bestEnd];
}

function clampRange(
  inner: NoteRange,
  outer: NoteRange,
): NoteRange {
  const low = Math.max(inner.lowestMidi, outer.lowestMidi);
  const high = Math.min(inner.highestMidi, outer.highestMidi);
  if (low > high) {
    return toRange(outer.lowestMidi, outer.highestMidi);
  }
  return toRange(low, high);
}

/** Heuristic profile confidence 0–1 (algorithm version vocal-confidence-v1). */
export function scoreProfileConfidence(outcomes: NoteOutcome[]): number {
  const tested = outcomes.length;
  const passed = outcomes.filter((o) => o.passed && !o.excluded).length;
  const withEffort = outcomes.filter((o) => o.effort != null).length;
  const avgConf =
    passed === 0
      ? 0
      : outcomes
          .filter((o) => o.passed)
          .reduce((s, o) => s + o.bestConfidence, 0) / passed;

  const coverage = Math.min(1, tested / 24);
  const passRatio = tested === 0 ? 0 : passed / tested;
  const effortRatio = tested === 0 ? 0 : withEffort / tested;

  return Math.min(
    1,
    Math.max(
      0,
      coverage * 0.25 + passRatio * 0.35 + avgConf * 0.25 + effortRatio * 0.15,
    ),
  );
}

export function classifyRanges(outcomes: NoteOutcome[]): {
  absolute: NoteRange;
  usable: NoteRange;
  comfortable: NoteRange;
  maximumPeakMidi: number;
} {
  const absoluteNotes = outcomes
    .filter((o) => o.passed && !o.excluded && o.bestConfidence >= 0.35)
    .map((o) => o.targetMidi);

  const usableNotes = outcomes
    .filter(
      (o) =>
        o.passed &&
        !o.excluded &&
        !o.pain &&
        o.effort != null &&
        o.effort !== "pain" &&
        o.effort <= 4,
    )
    .map((o) => o.targetMidi);

  const comfortableNotes = outcomes
    .filter(
      (o) =>
        o.passed &&
        !o.excluded &&
        !o.pain &&
        (o.effort === 1 || o.effort === 2),
    )
    .map((o) => o.targetMidi);

  const absSpan = longestContinuous(absoluteNotes);
  const useSpan = longestContinuous(usableNotes);
  const comfySpan = longestContinuous(comfortableNotes);

  if (!absSpan) {
    // Fallback placeholder when nothing passed — still valid schema shape.
    const fallback = toRange(48, 72);
    return {
      absolute: fallback,
      usable: fallback,
      comfortable: toRange(52, 67),
      maximumPeakMidi: 72,
    };
  }

  const absolute = toRange(absSpan[0], absSpan[1]);
  const usable = useSpan
    ? clampRange(toRange(useSpan[0], useSpan[1]), absolute)
    : absolute;
  const comfortable = comfySpan
    ? clampRange(toRange(comfySpan[0], comfySpan[1]), usable)
    : clampRange(
        toRange(
          usable.lowestMidi,
          Math.max(
            usable.lowestMidi,
            usable.lowestMidi +
              Math.floor((usable.highestMidi - usable.lowestMidi) * 0.75),
          ),
        ),
        usable,
      );

  const peakCandidates = usableNotes.filter((midi) => midi <= usable.highestMidi);
  const maximumPeakMidi =
    peakCandidates.length > 0
      ? Math.max(...peakCandidates)
      : usable.highestMidi;

  return { absolute, usable, comfortable, maximumPeakMidi };
}

export function deriveSectionPreferences(
  comfortable: NoteRange,
  usable: NoteRange,
  maximumPeakMidi: number,
) {
  const cLow = comfortable.lowestMidi;
  const cHigh = comfortable.highestMidi;
  const span = Math.max(1, cHigh - cLow);

  const verse = {
    preferredMinMidi: cLow,
    preferredMaxMidi: cLow + Math.floor(span * 0.55),
  };
  const preChorus = {
    preferredMinMidi: cLow + Math.floor(span * 0.2),
    preferredMaxMidi: Math.min(usable.highestMidi, cLow + Math.floor(span * 0.75)),
  };
  const chorus = {
    preferredMinMidi: cLow + Math.floor(span * 0.3),
    preferredMaxMidi: cHigh,
  };
  const bridge = {
    preferredMinMidi: cLow,
    preferredMaxMidi: Math.min(usable.highestMidi, maximumPeakMidi),
  };

  return { verse, preChorus, chorus, bridge, maximumPeakMidi };
}

export function buildRegistersFromOutcomes(outcomes: NoteOutcome[]) {
  const byMode = (
    mode: NoteOutcome["vocalMode"],
  ): { lowestMidi: number | null; highestMidi: number | null; lowestNote: string | null; highestNote: string | null } => {
    const midis = outcomes
      .filter((o) => o.passed && !o.excluded && o.vocalMode === mode)
      .map((o) => o.targetMidi);
    if (midis.length === 0) {
      return {
        lowestMidi: null,
        highestMidi: null,
        lowestNote: null,
        highestNote: null,
      };
    }
    const low = Math.min(...midis);
    const high = Math.max(...midis);
    return {
      lowestMidi: low,
      highestMidi: high,
      lowestNote: midiToNoteName(low),
      highestNote: midiToNoteName(high),
    };
  };

  return {
    chest: byMode("chest"),
    mix: byMode("mix"),
    head: byMode("head"),
    falsetto: byMode("falsetto"),
    vocalFry: byMode("vocal_fry"),
  };
}

export function generateVoiceProfile(input: {
  outcomes: NoteOutcome[];
  displayName: string;
  profileId?: string;
  engine?: VoiceProfile["measurement"]["engine"];
  engineVersion?: string;
}): VoiceProfile {
  const { absolute, usable, comfortable, maximumPeakMidi } = classifyRanges(
    input.outcomes,
  );
  const sectionPreferences = deriveSectionPreferences(
    comfortable,
    usable,
    maximumPeakMidi,
  );
  const registers = buildRegistersFromOutcomes(input.outcomes);
  const hasRegister = Object.values(registers).some((r) => r.lowestMidi != null);

  return {
    schemaVersion: "1.0",
    profileId: input.profileId ?? "dong-hyeon-kim-primary",
    displayName: input.displayName,
    referenceA4Hz: 440,
    ranges: { absolute, usable, comfortable },
    registers: hasRegister ? registers : emptyRegisters(),
    sectionPreferences,
    measurement: {
      engine: input.engine ?? "praat",
      engineVersion: input.engineVersion ?? "praat-cli",
      method: "filtered-autocorrelation",
      presetVersion: "vocal-profile-v1",
      measuredAt: new Date().toISOString(),
      confidence: scoreProfileConfidence(input.outcomes),
      manuallyEdited: false,
    },
  };
}
