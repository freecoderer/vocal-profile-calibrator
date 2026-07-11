export type VocalMelodyNote = {
  midi: number;
  startBeat: number;
  durationBeats: number;
  section: "verse" | "pre_chorus" | "chorus" | "bridge" | "other";
};

export type VocalMelodyEvaluation = {
  valid: boolean;
  personalized: boolean;
  hardViolations: Array<{
    noteIndex: number;
    type:
      | "BELOW_USABLE_RANGE"
      | "ABOVE_USABLE_RANGE"
      | "ABOVE_MAXIMUM_PEAK"
      | "SECTION_RANGE_VIOLATION"
      | "EXCLUDED_OR_PAIN_NOTE";
    message: string;
  }>;
  scores: {
    overall: number;
    comfortableDurationRatio: number;
    usableDurationRatio: number;
    highNotePenalty: number;
    leapPenalty: number;
    sectionFitScore: number;
  };
  recommendations: Array<{
    type:
      | "TRANSPOSE_SONG"
      | "CHANGE_VOCAL_OCTAVE"
      | "ADJUST_LOCAL_PHRASE"
      | "REGENERATE_MELODY";
    semitones?: number;
    message: string;
  }>;
};
