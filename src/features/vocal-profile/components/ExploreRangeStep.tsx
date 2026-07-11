"use client";

import { LivePitchPanel } from "./LivePitchPanel";
import { useLivePitch } from "../hooks/useLivePitch";
import { midiToNoteName } from "../lib/notes";

type Props = {
  mode: "low" | "high";
  stream: MediaStream | null;
  onConfirm: (midi: number) => void;
  onSkip?: () => void;
};

export function ExploreRangeStep({ mode, stream, onConfirm, onSkip }: Props) {
  const live = useLivePitch(stream, {
    enabled: Boolean(stream),
    trackExtreme: mode === "low" ? "low" : "high",
  });

  const confirmMidi = live.extremeMidi ?? live.heldMidi ?? live.frame.midi;

  return (
    <div className="space-y-4">
      <LivePitchPanel
        stepLabel={mode === "low" ? "1/2 낮은 음" : "2/2 높은 음"}
        title={mode === "low" ? "가장 낮게 '아—'" : "가장 높게 '아—'"}
        subtitle={
          mode === "low"
            ? "숨을 크게 들이쉬고, 편하게 낮은 소리를 내주세요. 절대음감이 필요 없습니다."
            : "무리하지 않는 선에서 높은 소리를 편하게 유지해 보세요."
        }
        hint="잠깐 유지하면 자동 감지돼요. 화면의 음이름을 보면서 맞추면 됩니다."
        note={live.frame.note}
        cents={live.frame.cents}
        rms={live.frame.rms}
        holdProgress={live.holdProgress}
        extremeLabel={mode === "low" ? "현재 최저음" : "현재 최고음"}
        extremeMidi={live.extremeMidi}
        confirmLabel="이 음으로 확정하기"
        confirmDisabled={confirmMidi == null}
        onConfirm={() => {
          if (confirmMidi != null) onConfirm(confirmMidi);
        }}
      />
      {onSkip && (
        <button
          type="button"
          onClick={onSkip}
          className="w-full text-sm text-stone-500 underline"
        >
          건너뛰고 시작음만 고르기
        </button>
      )}
      {confirmMidi != null && (
        <p className="text-center text-xs text-stone-500">
          확정 예정: {midiToNoteName(confirmMidi)}
        </p>
      )}
    </div>
  );
}
