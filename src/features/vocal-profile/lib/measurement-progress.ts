import { SUPPORTED_MIDI_RANGE } from "../config/analysis-config";
import type { MeasurePhase } from "./measurement-flow";
import { summarizeNotes } from "./note-pass";
import { midiToNoteName } from "./notes";
import type { VocalMeasurementSession } from "../schema/measurement-session.schema";

export const WIZARD_STEPS = [
  "prep",
  "mic",
  "explore-low",
  "explore-high",
  "start",
  "measure",
  "review",
] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number];

export type MeasurementProgressInfo = {
  wizardIndex: number;
  wizardTotal: number;
  wizardLabel: string;
  wizardRatio: number;
  phaseLabel: string;
  detail: string;
  measureRatio: number | null;
  notesPassed: number;
  notesAttempted: number;
  boundaryRemaining: number;
  estimateLabel: string;
};

const WIZARD_LABELS: Record<WizardStepId, string> = {
  prep: "준비",
  mic: "마이크",
  "explore-low": "낮은 음 탐색",
  "explore-high": "높은 음 탐색",
  start: "시작음",
  measure: "세미톤 측정",
  review: "결과",
};

const PHASE_LABELS: Record<MeasurePhase, string> = {
  descending: "하행 측정",
  ascending: "상행 측정",
  boundary_retest: "경계 재테스트",
  done: "완료",
};

export function buildMeasurementProgress(input: {
  step: WizardStepId;
  phase: MeasurePhase;
  session: VocalMeasurementSession;
  boundaryQueue: number[];
  exploredLowMidi: number | null;
  exploredHighMidi: number | null;
}): MeasurementProgressInfo {
  const wizardIndex = Math.max(0, WIZARD_STEPS.indexOf(input.step));
  const wizardTotal = WIZARD_STEPS.length;
  const outcomes = summarizeNotes(input.session.attempts);
  const notesPassed = outcomes.filter((o) => o.passed).length;
  const notesAttempted = outcomes.length;
  const boundaryRemaining =
    input.phase === "boundary_retest" ? input.boundaryQueue.length : 0;

  let measureRatio: number | null = null;
  let detail = "";
  let estimateLabel = "";

  if (input.step !== "measure" && input.step !== "review") {
    detail = `전체 흐름 ${wizardIndex + 1}/${wizardTotal}`;
    estimateLabel = "탐색·시작음 확정 후 본측정이 시작됩니다";
  } else if (input.phase === "done" || input.step === "review") {
    measureRatio = 1;
    detail = `통과 ${notesPassed}음 · 시도 ${notesAttempted}음`;
    estimateLabel = "측정 구간 완료";
  } else if (input.phase === "boundary_retest") {
    const total = Math.max(boundaryRemaining, 1);
    // We don't know original queue size; show remaining
    measureRatio = boundaryRemaining === 0 ? 1 : 0.85;
    detail = `경계 재테스트 남음 ${boundaryRemaining}개`;
    estimateLabel =
      boundaryRemaining === 0
        ? "곧 결과 화면"
        : `재테스트 약 ${boundaryRemaining}음 남음`;
  } else {
    const current = input.session.currentTargetMidi ?? input.session.startingMidi;
    const start = input.session.startingMidi;
    const lowBound =
      input.exploredLowMidi ?? SUPPORTED_MIDI_RANGE.lowestMidi;
    const highBound =
      input.exploredHighMidi ?? SUPPORTED_MIDI_RANGE.highestMidi;

    if (input.phase === "descending") {
      const span = Math.max(1, start - lowBound);
      const done = Math.min(span, Math.max(0, start - current));
      measureRatio = 0.05 + (done / span) * 0.4;
      detail = `하행 ${midiToNoteName(current)} (시작 ${midiToNoteName(start)} → 하한 ~${midiToNoteName(lowBound)})`;
      estimateLabel = `하행 대략 남은 반음 ≤ ${Math.max(0, current - lowBound)} · 이후 상행·재테스트`;
    } else {
      const span = Math.max(1, highBound - start);
      const done = Math.min(span, Math.max(0, current - start));
      measureRatio = 0.45 + (done / span) * 0.35;
      detail = `상행 ${midiToNoteName(current)} (시작 ${midiToNoteName(start)} → 상한 ~${midiToNoteName(highBound)})`;
      estimateLabel = `상행 대략 남은 반음 ≤ ${Math.max(0, highBound - current)} · 이후 경계 재테스트`;
    }
  }

  const wizardRatio = (wizardIndex + (measureRatio ?? 0.5)) / wizardTotal;

  return {
    wizardIndex,
    wizardTotal,
    wizardLabel: WIZARD_LABELS[input.step],
    wizardRatio: Math.min(1, Math.max(0, wizardRatio)),
    phaseLabel:
      input.step === "measure" || input.step === "review"
        ? PHASE_LABELS[input.phase]
        : WIZARD_LABELS[input.step],
    detail,
    measureRatio,
    notesPassed,
    notesAttempted,
    boundaryRemaining,
    estimateLabel,
  };
}

/** Suggest retarget when detected pitch is ≥1 semitone from target. */
export function suggestRetargetMidi(input: {
  targetMidi: number;
  detectedMidi: number | null;
  minSemitones?: number;
}): number | null {
  if (input.detectedMidi == null) return null;
  const gap = Math.abs(input.detectedMidi - input.targetMidi);
  const min = input.minSemitones ?? 1;
  if (gap < min) return null;
  if (
    input.detectedMidi < SUPPORTED_MIDI_RANGE.lowestMidi ||
    input.detectedMidi > SUPPORTED_MIDI_RANGE.highestMidi
  ) {
    return null;
  }
  return input.detectedMidi;
}
