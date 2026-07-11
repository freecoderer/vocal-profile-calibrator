import type { VocalAttemptFailureReason } from "../schema/analysis.schema";

const LABELS: Record<VocalAttemptFailureReason, string> = {
  NO_AUDIO_SIGNAL: "소리가 거의 잡히지 않음",
  INPUT_TOO_QUIET: "입력이 너무 작음 — 마이크를 가까이 / 더 크게",
  CLIPPING_DETECTED: "클리핑 — 볼륨을 낮추세요",
  NO_VOICED_FRAMES: "유성음(목소리)이 거의 없음",
  LOW_VOICED_RATIO: "목소리 구간이 짧음 — 더 길게 유지",
  PITCH_TOO_FAR_FROM_TARGET: "목표음과 피치가 멀음 — 화면의 실시간 음을 보고 맞춰보세요",
  PITCH_TOO_UNSTABLE: "피치가 불안정 — 흔들림을 줄이고 유지",
  INSUFFICIENT_STABLE_DURATION: "안정적으로 유지한 시간이 짧음",
  OCTAVE_ERROR_SUSPECTED: "옥타브가 어긋난 것으로 보임 — 한 옥타브 위/아래를 확인해보세요",
  BACKGROUND_NOISE_TOO_HIGH: "배경 소음이 큼",
  ANALYSIS_ERROR: "분석 기술적 오류 — 보컬 실패로 치지 않음, 다시 시도",
};

export function formatFailureReasons(
  reasons: VocalAttemptFailureReason[],
): string {
  if (reasons.length === 0) return "";
  return reasons.map((r) => LABELS[r] ?? r).join(" · ");
}
