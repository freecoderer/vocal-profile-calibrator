import type { VoiceProfile } from "@/features/vocal-profile/schema/voice-profile.schema";
import { TRANSPOSITION_SEARCH } from "@/features/vocal-profile/config/analysis-config";
import { evaluateMelody } from "./evaluate-melody";
import type { VocalMelodyNote } from "./types";

export type TranspositionCandidate = {
  semitones: number;
  octaveShift: number;
  score: number;
  valid: boolean;
  comfortableDurationRatio: number;
};

function shiftNotes(
  notes: VocalMelodyNote[],
  semitones: number,
): VocalMelodyNote[] {
  return notes.map((n) => ({ ...n, midi: n.midi + semitones }));
}

export function scoreTransposition(
  notes: VocalMelodyNote[],
  profile: VoiceProfile,
  semitones: number,
): TranspositionCandidate {
  const shifted = shiftNotes(notes, semitones);
  const evaluation = evaluateMelody(shifted, profile);
  return {
    semitones,
    octaveShift: 0,
    score: evaluation.valid
      ? evaluation.scores.overall
      : evaluation.scores.overall * 0.35,
    valid: evaluation.valid,
    comfortableDurationRatio: evaluation.scores.comfortableDurationRatio,
  };
}

/** PRD §30 order: try vocal octave (±12) then song transpose (−6…+6). */
export function findBestVocalKey(
  notes: VocalMelodyNote[],
  profile: VoiceProfile,
  options?: { minSemitones?: number; maxSemitones?: number },
): TranspositionCandidate {
  const min = options?.minSemitones ?? TRANSPOSITION_SEARCH.minSemitones;
  const max = options?.maxSemitones ?? TRANSPOSITION_SEARCH.maxSemitones;

  const candidates: TranspositionCandidate[] = [];

  for (const octaveShift of [0, 12, -12]) {
    for (let semitones = min; semitones <= max; semitones += 1) {
      const total = octaveShift + semitones;
      const shifted = shiftNotes(notes, total);
      const evaluation = evaluateMelody(shifted, profile);
      candidates.push({
        semitones,
        octaveShift: octaveShift / 12,
        score: evaluation.valid
          ? evaluation.scores.overall + (octaveShift === 0 ? 0.02 : 0)
          : evaluation.scores.overall * 0.35,
        valid: evaluation.valid,
        comfortableDurationRatio: evaluation.scores.comfortableDurationRatio,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.valid !== b.valid) return a.valid ? -1 : 1;
    return b.score - a.score;
  });

  return candidates[0];
}
