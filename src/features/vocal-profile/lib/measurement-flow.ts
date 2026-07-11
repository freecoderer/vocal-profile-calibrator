import { DEFAULT_ANALYSIS_THRESHOLDS, SUPPORTED_MIDI_RANGE } from "../config/analysis-config";
import type { VocalMeasurementAttempt } from "../schema/measurement-session.schema";
import type { VocalMeasurementSession } from "../schema/measurement-session.schema";
import { midiToNoteName } from "./notes";
import {
  attemptsForNote,
  isNoteFullyFailed,
  isNotePassed,
  nextAttemptNumber,
} from "./note-pass";

export type MeasurePhase =
  | "descending"
  | "ascending"
  | "boundary_retest"
  | "done";

export function getBoundaryRetestTargets(
  attempts: VocalMeasurementAttempt[],
): number[] {
  const passed = [
    ...new Set(
      attempts
        .filter((a) => a.analysis?.passed || a.manuallyApproved)
        .map((a) => a.targetMidi),
    ),
  ].sort((a, b) => a - b);

  if (passed.length === 0) return [];

  const lowest = passed[0];
  const highest = passed[passed.length - 1];
  const targets = new Set<number>([
    lowest,
    Math.max(SUPPORTED_MIDI_RANGE.lowestMidi, lowest - 1),
    highest,
    Math.min(SUPPORTED_MIDI_RANGE.highestMidi, highest + 1),
  ]);

  for (const midi of passed) {
    const noteAttempts = attemptsForNote(attempts, midi);
    const conf = Math.max(
      0,
      ...noteAttempts.map((a) => a.analysis?.confidence ?? 0),
    );
    if (conf > 0 && conf < 0.65) {
      targets.add(midi);
    }
    const passes = noteAttempts.filter((a) => a.analysis?.passed).length;
    const fails = noteAttempts.filter(
      (a) => a.analysis && !a.analysis.passed,
    ).length;
    if (passes > 0 && fails > 0) {
      targets.add(midi);
    }
  }

  return [...targets].sort((a, b) => a - b);
}

export function advanceAfterNoteResult(input: {
  session: VocalMeasurementSession;
  phase: MeasurePhase;
  targetMidi: number;
  consecutiveFailedNotes: number;
}): {
  phase: MeasurePhase;
  nextMidi: number | null;
  consecutiveFailedNotes: number;
  status: VocalMeasurementSession["status"];
} {
  const { session, phase, targetMidi } = input;
  const direction =
    phase === "descending"
      ? "descending"
      : phase === "ascending"
        ? "ascending"
        : "boundary_retest";

  const noteAttempts = attemptsForNote(session.attempts, targetMidi, direction);
  const max = DEFAULT_ANALYSIS_THRESHOLDS.maximumAttemptsPerNote;

  if (
    !isNotePassed(noteAttempts) &&
    noteAttempts.length < max &&
    !noteAttempts.some((a) => a.userInput.effort === "pain")
  ) {
    return {
      phase,
      nextMidi: targetMidi,
      consecutiveFailedNotes: input.consecutiveFailedNotes,
      status: session.status,
    };
  }

  if (noteAttempts.some((a) => a.userInput.effort === "pain")) {
    return finishDirection(session, phase, targetMidi);
  }

  let consecutive = input.consecutiveFailedNotes;
  if (isNoteFullyFailed(noteAttempts) || !isNotePassed(noteAttempts)) {
    consecutive += 1;
  } else {
    consecutive = 0;
  }

  if (
    consecutive >= DEFAULT_ANALYSIS_THRESHOLDS.consecutiveFailedNotesToStop
  ) {
    return finishDirection(session, phase, targetMidi);
  }

  if (phase === "descending") {
    const next = targetMidi - 1;
    if (next < SUPPORTED_MIDI_RANGE.lowestMidi) {
      return finishDirection(session, phase, targetMidi);
    }
    return {
      phase: "descending",
      nextMidi: next,
      consecutiveFailedNotes: consecutive,
      status: "measuring_descending",
    };
  }

  if (phase === "ascending") {
    const next = targetMidi + 1;
    if (next > SUPPORTED_MIDI_RANGE.highestMidi) {
      return finishDirection(session, phase, targetMidi);
    }
    return {
      phase: "ascending",
      nextMidi: next,
      consecutiveFailedNotes: consecutive,
      status: "measuring_ascending",
    };
  }

  // boundary retest: move through precomputed list stored as currentTarget; caller handles list
  return {
    phase: "boundary_retest",
    nextMidi: null,
    consecutiveFailedNotes: 0,
    status: "retesting_boundaries",
  };
}

function finishDirection(
  session: VocalMeasurementSession,
  phase: MeasurePhase,
  targetMidi: number,
): {
  phase: MeasurePhase;
  nextMidi: number | null;
  consecutiveFailedNotes: number;
  status: VocalMeasurementSession["status"];
} {
  if (phase === "descending") {
    return {
      phase: "ascending",
      nextMidi: session.startingMidi,
      consecutiveFailedNotes: 0,
      status: "measuring_ascending",
    };
  }
  if (phase === "ascending") {
    const targets = getBoundaryRetestTargets(session.attempts);
    return {
      phase: targets.length ? "boundary_retest" : "done",
      nextMidi: targets[0] ?? null,
      consecutiveFailedNotes: 0,
      status: targets.length ? "retesting_boundaries" : "review",
    };
  }
  return {
    phase: "done",
    nextMidi: null,
    consecutiveFailedNotes: 0,
    status: "review",
  };
}

export function labelForMidi(midi: number): string {
  return midiToNoteName(midi);
}

export function createAttemptShell(input: {
  targetMidi: number;
  direction: VocalMeasurementAttempt["direction"];
  attemptNumber: number;
  analysis: VocalMeasurementAttempt["analysis"];
  effort: VocalMeasurementAttempt["userInput"]["effort"];
  vocalMode: VocalMeasurementAttempt["userInput"]["vocalMode"];
}): VocalMeasurementAttempt {
  return {
    attemptId: `attempt-${crypto.randomUUID()}`,
    targetNote: midiToNoteName(input.targetMidi),
    targetMidi: input.targetMidi,
    direction: input.direction,
    attemptNumber: input.attemptNumber,
    startedAt: new Date().toISOString(),
    audioFilePath: null,
    analysis: input.analysis,
    userInput: {
      effort: input.effort,
      vocalMode: input.vocalMode,
      note: null,
    },
    manuallyApproved: false,
  };
}

export { nextAttemptNumber };
