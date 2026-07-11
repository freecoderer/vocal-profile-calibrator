import type { VocalMeasurementAttempt } from "../schema/measurement-session.schema";
import { DEFAULT_ANALYSIS_THRESHOLDS } from "../config/analysis-config";

export type NoteOutcome = {
  targetMidi: number;
  targetNote: string;
  passed: boolean;
  attemptCount: number;
  bestConfidence: number;
  effort: VocalMeasurementAttempt["userInput"]["effort"];
  vocalMode: VocalMeasurementAttempt["userInput"]["vocalMode"];
  pain: boolean;
  excluded: boolean;
};

export function attemptsForNote(
  attempts: VocalMeasurementAttempt[],
  targetMidi: number,
  direction?: VocalMeasurementAttempt["direction"],
): VocalMeasurementAttempt[] {
  return attempts.filter(
    (a) =>
      a.targetMidi === targetMidi &&
      (direction == null || a.direction === direction),
  );
}

/** PRD §13: pass with ≥2/3 analysis passes, or 2 consecutive high-confidence passes. */
export function isNotePassed(
  noteAttempts: VocalMeasurementAttempt[],
  highConfidence = 0.8,
): boolean {
  const analyzed = noteAttempts.filter((a) => a.analysis != null);
  if (analyzed.some((a) => a.manuallyApproved)) {
    return true;
  }

  const passes = analyzed.filter((a) => a.analysis?.passed).length;
  if (passes >= 2) {
    return true;
  }

  for (let i = 1; i < analyzed.length; i += 1) {
    const prev = analyzed[i - 1];
    const cur = analyzed[i];
    if (
      prev.analysis?.passed &&
      cur.analysis?.passed &&
      (prev.analysis.confidence ?? 0) >= highConfidence &&
      (cur.analysis.confidence ?? 0) >= highConfidence
    ) {
      return true;
    }
  }

  return false;
}

export function isNoteFullyFailed(
  noteAttempts: VocalMeasurementAttempt[],
  maxAttempts = DEFAULT_ANALYSIS_THRESHOLDS.maximumAttemptsPerNote,
): boolean {
  if (noteAttempts.length < maxAttempts) {
    return false;
  }
  return !isNotePassed(noteAttempts);
}

export function summarizeNotes(
  attempts: VocalMeasurementAttempt[],
): NoteOutcome[] {
  const byMidi = new Map<number, VocalMeasurementAttempt[]>();
  for (const attempt of attempts) {
    const list = byMidi.get(attempt.targetMidi) ?? [];
    list.push(attempt);
    byMidi.set(attempt.targetMidi, list);
  }

  const outcomes: NoteOutcome[] = [];
  for (const [targetMidi, list] of [...byMidi.entries()].sort(
    (a, b) => a[0] - b[0],
  )) {
    const latest = list[list.length - 1];
    const effortValues = list
      .map((a) => a.userInput.effort)
      .filter((e) => e != null);
    const pain = effortValues.includes("pain");
    const numericEfforts = effortValues.filter(
      (e): e is 1 | 2 | 3 | 4 | 5 => typeof e === "number",
    );
    const effort: NoteOutcome["effort"] =
      pain
        ? "pain"
        : numericEfforts.length > 0
          ? (Math.max(...numericEfforts) as 1 | 2 | 3 | 4 | 5)
          : latest.userInput.effort;

    outcomes.push({
      targetMidi,
      targetNote: latest.targetNote,
      passed: isNotePassed(list),
      attemptCount: list.length,
      bestConfidence: Math.max(
        0,
        ...list.map((a) => a.analysis?.confidence ?? 0),
      ),
      effort,
      vocalMode: latest.userInput.vocalMode,
      pain,
      excluded: Boolean(latest.userInput.note?.includes("[excluded]")),
    });
  }
  return outcomes;
}

export function nextAttemptNumber(
  noteAttempts: VocalMeasurementAttempt[],
): number {
  return Math.min(
    DEFAULT_ANALYSIS_THRESHOLDS.maximumAttemptsPerNote,
    noteAttempts.length + 1,
  );
}
