"use client";

import { midiToNoteName } from "../lib/notes";

type Props = {
  title: string;
  subtitle?: string;
  hint?: string;
  stepLabel?: string;
  note: string | null;
  cents: number | null;
  rms: number;
  holdProgress: number;
  detectingLabel?: string;
  extremeLabel?: string;
  extremeMidi: number | null;
  targetNote?: string | null;
  targetCentsHint?: string | null;
  confirmLabel?: string;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
};

export function LivePitchPanel({
  title,
  subtitle,
  hint,
  stepLabel,
  note,
  cents,
  rms,
  holdProgress,
  detectingLabel = "감지 중",
  extremeLabel = "현재 기록",
  extremeMidi,
  targetNote,
  targetCentsHint,
  confirmLabel = "이 음으로 확정하기",
  onConfirm,
  confirmDisabled,
}: Props) {
  const bars = 20;
  const lit = Math.min(bars, Math.round(rms * 80));
  const centsText =
    cents == null
      ? ""
      : ` (${cents >= 0 ? "+" : ""}${Math.round(cents)}¢)`;

  const ring = Math.max(0, Math.min(1, holdProgress));
  const circumference = 2 * Math.PI * 42;
  const dash = circumference * ring;

  return (
    <div className="flex flex-col items-center gap-5 rounded-2xl border border-stone-800 bg-stone-950 px-6 py-8 text-stone-50">
      {stepLabel && (
        <span className="rounded-full bg-sky-600/90 px-4 py-1 text-sm font-medium">
          {stepLabel}
        </span>
      )}

      <div className="space-y-2 text-center">
        <h2 className="text-3xl font-bold tracking-tight">{title}</h2>
        {subtitle && (
          <p className="max-w-sm text-sm text-stone-400">{subtitle}</p>
        )}
        {hint && <p className="text-xs text-stone-500">{hint}</p>}
        {targetNote && (
          <p className="text-sm text-sky-300">
            목표: <span className="font-semibold">{targetNote}</span>
            {targetCentsHint ? ` · ${targetCentsHint}` : ""}
          </p>
        )}
      </div>

      <div className="flex h-10 items-end gap-1">
        {Array.from({ length: bars }, (_, i) => (
          <span
            key={i}
            className={`w-2 rounded-sm ${
              i < lit ? "bg-emerald-400" : "bg-stone-700"
            }`}
            style={{ height: `${20 + (i % 5) * 8}%` }}
          />
        ))}
      </div>

      <p className="text-5xl font-semibold tracking-tight">
        {note ? (
          <>
            {note}
            <span className="text-2xl font-normal text-stone-400">
              {centsText}
            </span>
          </>
        ) : (
          <span className="text-stone-500">—</span>
        )}
      </p>

      <div className="relative flex h-28 w-28 items-center justify-center">
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="#334155"
            strokeWidth="6"
          />
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
          />
        </svg>
        <div className="text-center text-sm text-stone-300">
          {ring >= 1 ? (
            <span className="font-medium text-emerald-400">안정</span>
          ) : (
            detectingLabel
          )}
        </div>
      </div>

      <div className="w-full max-w-sm rounded-xl bg-sky-950/80 px-4 py-3 text-center">
        <p className="text-xs text-sky-200/80">{extremeLabel}</p>
        <p className="text-3xl font-bold text-sky-300">
          {extremeMidi != null ? midiToNoteName(extremeMidi) : "—"}
        </p>
        <p className="text-xs text-sky-200/60">
          더 극단적인 음이 나오면 자동으로 갱신돼요
        </p>
      </div>

      {onConfirm && (
        <button
          type="button"
          disabled={confirmDisabled}
          onClick={onConfirm}
          className="w-full max-w-sm rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 px-4 py-3 text-base font-semibold text-white disabled:opacity-40"
        >
          {confirmLabel}
        </button>
      )}
    </div>
  );
}
