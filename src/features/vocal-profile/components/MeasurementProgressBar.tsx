"use client";

import type { MeasurementProgressInfo } from "../lib/measurement-progress";

type Props = {
  info: MeasurementProgressInfo;
};

export function MeasurementProgressBar({ info }: Props) {
  const pct = Math.round(info.wizardRatio * 100);
  return (
    <div className="space-y-2 rounded-xl border border-stone-200 bg-white px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-medium text-stone-900">
          {info.phaseLabel}
          <span className="ml-2 font-normal text-stone-500">
            ({info.wizardIndex + 1}/{info.wizardTotal} · {info.wizardLabel})
          </span>
        </span>
        <span className="tabular-nums text-stone-600">{pct}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-stone-200">
        <div
          className="h-full rounded-full bg-teal-600 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-xs text-stone-600">{info.detail}</p>
      <p className="text-xs text-stone-500">{info.estimateLabel}</p>
      {(info.notesAttempted > 0 || info.boundaryRemaining > 0) && (
        <p className="text-xs text-stone-500">
          통과 {info.notesPassed} / 시도한 음 {info.notesAttempted}
          {info.boundaryRemaining > 0
            ? ` · 재테스트 남음 ${info.boundaryRemaining}`
            : ""}
        </p>
      )}
    </div>
  );
}
