"use client";

import { useState } from "react";
import { MEASUREMENT_TIMING } from "../config/analysis-config";
import { useMicrophone } from "../hooks/useMicrophone";
import { useNoteRecorder } from "../hooks/useNoteRecorder";
import { midiToHz } from "../lib/frequency";
import { midiToNoteName, noteNameToMidi } from "../lib/notes";
import type { VocalAttemptAnalysis } from "../schema/analysis.schema";
import type { VocalMeasurementAttempt } from "../schema/measurement-session.schema";

type EffortValue = VocalMeasurementAttempt["userInput"]["effort"];
type VocalMode = VocalMeasurementAttempt["userInput"]["vocalMode"];

type Props = {
  targetNote: string;
  onTargetNoteChange: (note: string) => void;
  effort: EffortValue;
  onEffortChange: (effort: EffortValue) => void;
  vocalMode: VocalMode;
  onVocalModeChange: (mode: VocalMode) => void;
  onAttemptCaptured: (attempt: VocalMeasurementAttempt) => void;
};

function randomId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function PraatCapturePanel({
  targetNote,
  onTargetNoteChange,
  effort,
  onEffortChange,
  vocalMode,
  onVocalModeChange,
  onAttemptCaptured,
}: Props) {
  const mic = useMicrophone();
  const recorder = useNoteRecorder();
  const [busy, setBusy] = useState(false);
  const [lastAnalysis, setLastAnalysis] = useState<VocalAttemptAnalysis | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);

  async function handleEnableMic() {
    setMessage(null);
    try {
      await mic.requestAccess(mic.deviceId);
      setMessage("Microphone ready");
    } catch {
      setMessage(mic.error ?? "Microphone permission denied");
    }
  }

  async function handleRecordAndAnalyze() {
    setMessage(null);
    setLastAnalysis(null);

    let targetMidi: number;
    try {
      targetMidi = noteNameToMidi(targetNote);
    } catch {
      setMessage(`Invalid note: ${targetNote}`);
      return;
    }

    if (!mic.streamRef.current) {
      setMessage("Enable the microphone first");
      return;
    }

    setBusy(true);
    try {
      const blob = await recorder.runMeasurement(
        mic.streamRef.current,
        midiToHz(targetMidi),
      );
      if (!blob) {
        setMessage(recorder.error ?? "Recording cancelled");
        return;
      }

      const form = new FormData();
      form.append("audio", blob, "attempt.wav");
      form.append(
        "meta",
        JSON.stringify({
          targetNote: midiToNoteName(targetMidi),
          targetMidi,
          attemptNumber: 1,
          direction: "manual",
          referenceA4Hz: 440,
        }),
      );

      const response = await fetch("/api/vocal-profile/analyze-attempt", {
        method: "POST",
        body: form,
      });
      const payload = (await response.json()) as {
        success: boolean;
        analysis: VocalAttemptAnalysis | null;
        error: { code: string; message: string } | null;
      };

      if (!payload.success || !payload.analysis) {
        setMessage(payload.error?.message ?? "Praat analysis failed");
        return;
      }

      setLastAnalysis(payload.analysis);

      const attempt: VocalMeasurementAttempt = {
        attemptId: randomId("attempt"),
        targetNote: payload.analysis.targetNote,
        targetMidi: payload.analysis.targetMidi,
        direction: "manual",
        attemptNumber: 1,
        startedAt: new Date().toISOString(),
        audioFilePath: null,
        analysis: payload.analysis,
        userInput: {
          effort,
          vocalMode,
          note: null,
        },
        manuallyApproved: false,
      };

      onAttemptCaptured(attempt);
      setMessage(
        payload.analysis.passed
          ? `Praat pass · ${payload.analysis.targetNote} · ${payload.analysis.centsError?.toFixed(1)} cents`
          : `Praat fail · ${payload.analysis.failureReasons.join(", ") || "criteria"}`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Capture failed");
    } finally {
      setBusy(false);
      recorder.reset();
    }
  }

  const levelPct = Math.min(100, Math.round(mic.level * 300));

  return (
    <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
      <h2 className="text-lg font-medium text-stone-900">
        Record + Praat analyze
      </h2>
      <p className="text-sm text-stone-600">
        Plays a reference tone, records{" "}
        {MEASUREMENT_TIMING.recordingDurationMs / 1000}s as WAV, then runs the
        local Praat script. Result is appended to the RAW session.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1 text-sm">
          <span className="text-stone-600">Target note</span>
          <input
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-2"
            value={targetNote}
            onChange={(e) => onTargetNoteChange(e.target.value)}
            placeholder="C3"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-stone-600">Microphone</span>
          <select
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-2"
            value={mic.deviceId ?? ""}
            onChange={(e) => void mic.setDeviceId(e.target.value)}
          >
            {mic.devices.length === 0 ? (
              <option value="">No device listed yet</option>
            ) : (
              mic.devices.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || `Mic ${device.deviceId.slice(0, 8)}`}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-stone-600">Effort</span>
          <select
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-2"
            value={effort === null ? "" : String(effort)}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "pain") onEffortChange("pain");
              else onEffortChange(Number(v) as 1 | 2 | 3 | 4 | 5);
            }}
          >
            <option value="1">1 — Very comfortable</option>
            <option value="2">2 — Comfortable</option>
            <option value="3">3 — Concentration</option>
            <option value="4">4 — Difficult but usable</option>
            <option value="5">5 — Near limit</option>
            <option value="pain">Pain</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-stone-600">Vocal mode</span>
          <select
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-2"
            value={vocalMode}
            onChange={(e) => onVocalModeChange(e.target.value as VocalMode)}
          >
            <option value="unknown">unknown</option>
            <option value="chest">chest</option>
            <option value="mix">mix</option>
            <option value="head">head</option>
            <option value="falsetto">falsetto</option>
            <option value="vocal_fry">vocal_fry</option>
          </select>
        </label>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-xs text-stone-500">
          <span>Input level</span>
          <span>
            {mic.clipping ? "CLIPPING" : mic.permission === "granted" ? "live" : "off"}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded bg-stone-200">
          <div
            className={`h-full transition-all ${mic.clipping ? "bg-red-600" : "bg-teal-600"}`}
            style={{ width: `${levelPct}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void handleEnableMic()}
          className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm hover:bg-stone-50"
        >
          Enable microphone
        </button>
        <button
          type="button"
          disabled={busy || mic.permission !== "granted"}
          onClick={() => void handleRecordAndAnalyze()}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy
            ? `${recorder.phase}${recorder.countdown != null ? ` ${recorder.countdown}` : ""}…`
            : "Record + analyze with Praat"}
        </button>
      </div>

      {lastAnalysis && (
        <dl className="grid grid-cols-2 gap-2 rounded-md border border-stone-200 bg-white p-3 text-xs text-stone-700">
          <div>
            <dt className="text-stone-500">Result</dt>
            <dd className="font-medium">
              {lastAnalysis.passed ? "PASS" : "FAIL"}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">Median</dt>
            <dd>
              {lastAnalysis.medianHz?.toFixed(2) ?? "—"} Hz (
              {lastAnalysis.centsError?.toFixed(1) ?? "—"} cents)
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">Voiced ratio</dt>
            <dd>{(lastAnalysis.voicedRatio * 100).toFixed(0)}%</dd>
          </div>
          <div>
            <dt className="text-stone-500">Stable</dt>
            <dd>{lastAnalysis.stableDurationSeconds.toFixed(2)} s</dd>
          </div>
        </dl>
      )}

      {message && (
        <p className="text-sm text-stone-700" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
