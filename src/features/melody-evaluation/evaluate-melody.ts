import type { VoiceProfile } from "@/features/vocal-profile/schema/voice-profile.schema";
import type { VocalMelodyEvaluation, VocalMelodyNote } from "./types";

function sectionPreferred(
  profile: VoiceProfile,
  section: VocalMelodyNote["section"],
): { min: number; max: number } | null {
  switch (section) {
    case "verse":
      return {
        min: profile.sectionPreferences.verse.preferredMinMidi,
        max: profile.sectionPreferences.verse.preferredMaxMidi,
      };
    case "pre_chorus":
      return {
        min: profile.sectionPreferences.preChorus.preferredMinMidi,
        max: profile.sectionPreferences.preChorus.preferredMaxMidi,
      };
    case "chorus":
      return {
        min: profile.sectionPreferences.chorus.preferredMinMidi,
        max: profile.sectionPreferences.chorus.preferredMaxMidi,
      };
    case "bridge":
      return {
        min: profile.sectionPreferences.bridge.preferredMinMidi,
        max: profile.sectionPreferences.bridge.preferredMaxMidi,
      };
    default:
      return null;
  }
}

export function evaluateMelody(
  notes: VocalMelodyNote[],
  profile: VoiceProfile,
  options?: { personalized?: boolean; excludedMidi?: number[] },
): VocalMelodyEvaluation {
  const usable = profile.ranges.usable;
  const comfortable = profile.ranges.comfortable;
  const peak = profile.sectionPreferences.maximumPeakMidi;
  const excluded = new Set(options?.excludedMidi ?? []);

  const hardViolations: VocalMelodyEvaluation["hardViolations"] = [];
  let totalDur = 0;
  let comfortableDur = 0;
  let usableDur = 0;
  let highNotePenalty = 0;
  let leapPenalty = 0;
  let sectionFitScore = 1;

  for (let i = 0; i < notes.length; i += 1) {
    const note = notes[i];
    const dur = Math.max(0.01, note.durationBeats);
    totalDur += dur;

    if (excluded.has(note.midi)) {
      hardViolations.push({
        noteIndex: i,
        type: "EXCLUDED_OR_PAIN_NOTE",
        message: `MIDI ${note.midi} is excluded or marked painful`,
      });
    }
    if (note.midi < usable.lowestMidi) {
      hardViolations.push({
        noteIndex: i,
        type: "BELOW_USABLE_RANGE",
        message: `MIDI ${note.midi} below usable ${usable.lowestNote}`,
      });
    } else if (note.midi > usable.highestMidi) {
      hardViolations.push({
        noteIndex: i,
        type: "ABOVE_USABLE_RANGE",
        message: `MIDI ${note.midi} above usable ${usable.highestNote}`,
      });
    }
    if (note.midi > peak) {
      hardViolations.push({
        noteIndex: i,
        type: "ABOVE_MAXIMUM_PEAK",
        message: `MIDI ${note.midi} above maximum peak ${peak}`,
      });
    }

    const pref = sectionPreferred(profile, note.section);
    if (pref && (note.midi < pref.min || note.midi > pref.max)) {
      hardViolations.push({
        noteIndex: i,
        type: "SECTION_RANGE_VIOLATION",
        message: `${note.section} prefers ${pref.min}–${pref.max}, got ${note.midi}`,
      });
      sectionFitScore *= 0.92;
    }

    if (note.midi >= usable.lowestMidi && note.midi <= usable.highestMidi) {
      usableDur += dur;
    }
    if (
      note.midi >= comfortable.lowestMidi &&
      note.midi <= comfortable.highestMidi
    ) {
      comfortableDur += dur;
    } else if (note.midi > comfortable.highestMidi) {
      highNotePenalty += dur * 0.15;
    }

    if (i > 0) {
      const leap = Math.abs(note.midi - notes[i - 1].midi);
      if (leap >= 7 && note.midi >= comfortable.highestMidi - 2) {
        leapPenalty += 0.08;
      }
    }
  }

  const comfortableDurationRatio = totalDur === 0 ? 0 : comfortableDur / totalDur;
  const usableDurationRatio = totalDur === 0 ? 0 : usableDur / totalDur;
  const comfortTargetPenalty =
    comfortableDurationRatio >= 0.8 ? 0 : (0.8 - comfortableDurationRatio) * 0.5;

  const overall = Math.max(
    0,
    Math.min(
      1,
      comfortableDurationRatio * 0.55 +
        usableDurationRatio * 0.25 +
        sectionFitScore * 0.2 -
        highNotePenalty -
        leapPenalty -
        comfortTargetPenalty,
    ),
  );

  const recommendations: VocalMelodyEvaluation["recommendations"] = [];
  if (hardViolations.some((v) => v.type.includes("USABLE") || v.type === "ABOVE_MAXIMUM_PEAK")) {
    recommendations.push({
      type: "CHANGE_VOCAL_OCTAVE",
      message: "Try shifting the vocal octave before rewriting the melody.",
    });
    recommendations.push({
      type: "TRANSPOSE_SONG",
      message: "Score alternate song keys (±6 semitones).",
    });
  }
  if (comfortableDurationRatio < 0.8) {
    recommendations.push({
      type: "ADJUST_LOCAL_PHRASE",
      message: "Pull sustained notes into the comfortable range.",
    });
  }
  if (hardViolations.length > 3) {
    recommendations.push({
      type: "REGENERATE_MELODY",
      message: "Too many hard violations — regenerate after key/octave search.",
    });
  }

  return {
    valid: hardViolations.length === 0,
    personalized: options?.personalized ?? true,
    hardViolations,
    scores: {
      overall,
      comfortableDurationRatio,
      usableDurationRatio,
      highNotePenalty,
      leapPenalty,
      sectionFitScore,
    },
    recommendations,
  };
}
