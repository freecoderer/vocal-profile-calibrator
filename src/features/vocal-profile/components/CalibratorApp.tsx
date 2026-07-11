"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ANALYSIS_PRESETS,
  MEASUREMENT_TIMING,
  type AnalysisPreset,
} from "../config/analysis-config";
import { useMicrophone } from "../hooks/useMicrophone";
import { useNoteRecorder } from "../hooks/useNoteRecorder";
import { useLivePitch } from "../hooks/useLivePitch";
import { midiToHz, hzToNearestMidi } from "../lib/frequency";
import { formatFailureReasons } from "../lib/failure-labels";
import {
  advanceAfterNoteResult,
  createAttemptShell,
  getBoundaryRetestTargets,
  type MeasurePhase,
  nextAttemptNumber,
} from "../lib/measurement-flow";
import { attemptsForNote, isNoteFullyFailed, isNotePassed, summarizeNotes } from "../lib/note-pass";
import { midiToNoteName, noteNameToMidi } from "../lib/notes";
import { generateVoiceProfile } from "../lib/profile-generator";
import {
  buildRawExport,
  createEmptySession,
  downloadJson,
  parseRawExport,
  rawExportFilename,
} from "../lib/raw-session";
import type { VocalAttemptAnalysis } from "../schema/analysis.schema";
import type {
  VocalMeasurementAttempt,
  VocalMeasurementSession,
} from "../schema/measurement-session.schema";
import type { VoiceProfile } from "../schema/voice-profile.schema";
import {
  buildMeasurementProgress,
  suggestRetargetMidi,
  type WizardStepId,
} from "../lib/measurement-progress";
import { MeasurementProgressBar } from "./MeasurementProgressBar";
import { PianoRangeView } from "./PianoRangeView";
import { LivePitchPanel } from "./LivePitchPanel";
import { ExploreRangeStep } from "./ExploreRangeStep";
import {
  evaluateMelody,
  findBestVocalKey,
  type VocalMelodyNote,
} from "@/features/melody-evaluation";

const STORAGE_KEY = "vocal-checker:calibrator-v3";

type WizardStep = WizardStepId;

type EffortValue = VocalMeasurementAttempt["userInput"]["effort"];

type Persisted = {
  step: WizardStep;
  displayName: string;
  session: VocalMeasurementSession;
  phase: MeasurePhase;
  consecutiveFailedNotes: number;
  boundaryQueue: number[];
  profile: VoiceProfile | null;
};

const PREP_ITEMS = [
  "Use a quiet room.",
  "Keep the mic about 15–25 cm from your mouth.",
  "Disable Auto-Tune, pitch correction, reverb, compression, and noise gates.",
  "Sing at a natural volume after a short warm-up.",
  "Stop immediately if there is pain — do not force extremes.",
  "Tuning reference is A4 = 440 Hz.",
];

export function CalibratorApp() {
  const [step, setStep] = useState<WizardStep>("prep");
  const [prepOk, setPrepOk] = useState(false);
  const [displayName, setDisplayName] = useState("Dong Hyeon Kim");
  const [session, setSession] = useState<VocalMeasurementSession>(() =>
    createEmptySession({ startingNote: "C3" }),
  );
  const [phase, setPhase] = useState<MeasurePhase>("descending");
  const [consecutiveFailedNotes, setConsecutiveFailedNotes] = useState(0);
  const [boundaryQueue, setBoundaryQueue] = useState<number[]>([]);
  const [effort, setEffort] = useState<EffortValue>(2);
  const [vocalMode, setVocalMode] =
    useState<VocalMeasurementAttempt["userInput"]["vocalMode"]>("unknown");
  const [askEffort, setAskEffort] = useState(false);
  const [pendingAnalysis, setPendingAnalysis] =
    useState<VocalAttemptAnalysis | null>(null);
  const [profile, setProfile] = useState<VoiceProfile | null>(null);
  const [selectedMidi, setSelectedMidi] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [noiseOverride, setNoiseOverride] = useState(false);
  const [testBlobUrl, setTestBlobUrl] = useState<string | null>(null);
  const [preset, setPreset] = useState<AnalysisPreset>("lenient");
  const [exploredLowMidi, setExploredLowMidi] = useState<number | null>(null);
  const [exploredHighMidi, setExploredHighMidi] = useState<number | null>(null);

  const mic = useMicrophone();
  const recorder = useNoteRecorder();
  const liveMeasure = useLivePitch(mic.stream, {
    enabled: step === "measure" && Boolean(mic.stream),
    targetMidi: session.currentTargetMidi,
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Persisted;
        setStep(parsed.step);
        setDisplayName(parsed.displayName);
        setSession(parsed.session);
        setPhase(parsed.phase);
        setConsecutiveFailedNotes(parsed.consecutiveFailedNotes);
        setBoundaryQueue(parsed.boundaryQueue);
        setProfile(parsed.profile);
        if (parsed.step !== "prep") setPrepOk(true);
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const payload: Persisted = {
      step,
      displayName,
      session,
      phase,
      consecutiveFailedNotes,
      boundaryQueue,
      profile,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [
    hydrated,
    step,
    displayName,
    session,
    phase,
    consecutiveFailedNotes,
    boundaryQueue,
    profile,
  ]);

  const currentMidi = session.currentTargetMidi ?? session.startingMidi;
  const outcomes = useMemo(
    () => summarizeNotes(session.attempts),
    [session.attempts],
  );

  const rawExport = useMemo(
    () => buildRawExport({ session, displayName }),
    [session, displayName],
  );

  const progressInfo = useMemo(
    () =>
      buildMeasurementProgress({
        step,
        phase,
        session,
        boundaryQueue,
        exploredLowMidi,
        exploredHighMidi,
      }),
    [
      step,
      phase,
      session,
      boundaryQueue,
      exploredLowMidi,
      exploredHighMidi,
    ],
  );

  const liveDetectedMidi =
    liveMeasure.frame.hz != null
      ? hzToNearestMidi(liveMeasure.frame.hz)
      : liveMeasure.frame.midi;

  const liveRetargetMidi = suggestRetargetMidi({
    targetMidi: currentMidi,
    detectedMidi: liveDetectedMidi,
  });

  const analysisRetargetMidi =
    pendingAnalysis &&
    !pendingAnalysis.passed &&
    (pendingAnalysis.failureReasons.includes("PITCH_TOO_FAR_FROM_TARGET") ||
      pendingAnalysis.failureReasons.includes("OCTAVE_ERROR_SUSPECTED"))
      ? suggestRetargetMidi({
          targetMidi: currentMidi,
          detectedMidi:
            pendingAnalysis.medianMidi != null
              ? Math.round(pendingAnalysis.medianMidi)
              : pendingAnalysis.medianHz != null
                ? hzToNearestMidi(pendingAnalysis.medianHz)
                : null,
        })
      : null;

  function retargetTo(midi: number) {
    touchSession((prev) => ({
      ...prev,
      currentTargetMidi: midi,
      currentTargetNote: midiToNoteName(midi),
    }));
    setPendingAnalysis(null);
    setAskEffort(false);
    setMessage(
      `타깃을 ${midiToNoteName(midi)}로 바꿨습니다. (이전 음은 Fail로 남고, 새 음을 다시 녹음하세요)`,
    );
  }

  const micReady =
    mic.permission === "granted" &&
    mic.level > 0.002 &&
    !mic.clipping &&
    (mic.peak < 0.9 || noiseOverride);

  function touchSession(
    updater: (prev: VocalMeasurementSession) => VocalMeasurementSession,
  ) {
    setSession((prev) => ({
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    }));
  }

  function beginMeasurement(startingNote: string) {
    const startingMidi = noteNameToMidi(startingNote);
    const next = createEmptySession({ startingNote });
    next.status = "measuring_descending";
    next.startingNote = startingNote;
    next.startingMidi = startingMidi;
    next.currentTargetNote = startingNote;
    next.currentTargetMidi = startingMidi;
    next.microphone = {
      deviceId: mic.deviceId,
      label: mic.devices.find((d) => d.deviceId === mic.deviceId)?.label ?? null,
      sampleRate: null,
    };
    setSession(next);
    setPhase("descending");
    setConsecutiveFailedNotes(0);
    setBoundaryQueue([]);
    setProfile(null);
    setStep("measure");
    setMessage(`Descending from ${startingNote}`);
  }

  async function runPraatAttempt() {
    if (!mic.streamRef.current) {
      setMessage("Enable the microphone first");
      return;
    }
    setBusy(true);
    setMessage(null);
    setPendingAnalysis(null);
    try {
      const direction =
        phase === "descending"
          ? "descending"
          : phase === "ascending"
            ? "ascending"
            : "boundary_retest";
      const noteAttempts = attemptsForNote(
        session.attempts,
        currentMidi,
        direction,
      );
      const attemptNumber = nextAttemptNumber(noteAttempts);

      const blob = await recorder.runMeasurement(
        mic.streamRef.current,
        midiToHz(currentMidi),
      );
      if (!blob) {
        setMessage(recorder.error ?? "Recording failed (not counted as vocal fail)");
        return;
      }

      const form = new FormData();
      form.append("audio", blob, "attempt.wav");
      form.append(
        "meta",
        JSON.stringify({
          sessionId: session.sessionId,
          targetNote: midiToNoteName(currentMidi),
          targetMidi: currentMidi,
          attemptNumber,
          direction,
          referenceA4Hz: 440,
          preset,
        }),
      );

      const res = await fetch("/api/vocal-profile/analyze-attempt", {
        method: "POST",
        body: form,
      });
      const payload = (await res.json()) as {
        success: boolean;
        analysis: VocalAttemptAnalysis | null;
        error: { code: string; message: string } | null;
      };

      if (!payload.success || !payload.analysis) {
        setMessage(
          payload.error?.message ??
            "Praat analysis failed — retry (not counted as vocal fail)",
        );
        return;
      }

      setPendingAnalysis(payload.analysis);
      const nearBoundary =
        Math.abs(currentMidi - session.startingMidi) >= 5 ||
        !payload.analysis.passed ||
        (payload.analysis.confidence ?? 0) < 0.7;
      setAskEffort(nearBoundary);
      if (!nearBoundary) {
        await commitAttempt(payload.analysis, effort);
      } else {
        const why = formatFailureReasons(payload.analysis.failureReasons);
        setMessage(
          payload.analysis.passed
            ? "Pass — set effort, then Continue"
            : `Fail — ${why || payload.analysis.failureReasons.join(", ")}`,
        );
      }
    } finally {
      setBusy(false);
      recorder.reset();
    }
  }

  async function commitAttempt(
    analysis: VocalAttemptAnalysis,
    effortValue: EffortValue,
  ) {
    const direction =
      phase === "descending"
        ? "descending"
        : phase === "ascending"
          ? "ascending"
          : "boundary_retest";
    const noteAttempts = attemptsForNote(
      session.attempts,
      currentMidi,
      direction,
    );
    const attempt = createAttemptShell({
      targetMidi: currentMidi,
      direction,
      attemptNumber: nextAttemptNumber(noteAttempts),
      analysis,
      effort: effortValue,
      vocalMode,
    });

    let nextSession: VocalMeasurementSession = {
      ...session,
      attempts: [...session.attempts, attempt],
      updatedAt: new Date().toISOString(),
    };

    if (effortValue === "pain") {
      const advanced = advanceAfterNoteResult({
        session: nextSession,
        phase,
        targetMidi: currentMidi,
        consecutiveFailedNotes,
      });
      applyAdvance(nextSession, advanced);
      setPendingAnalysis(null);
      setAskEffort(false);
      return;
    }

    const noteAttemptsAfter = attemptsForNote(
      nextSession.attempts,
      currentMidi,
      direction,
    );
    const decided =
      isNotePassed(noteAttemptsAfter) || isNoteFullyFailed(noteAttemptsAfter);

    if (!decided) {
      setSession(nextSession);
      setPendingAnalysis(null);
      setAskEffort(false);
      setMessage(
        `Attempt ${attempt.attemptNumber} saved — record again for this note`,
      );
      return;
    }

    if (phase === "boundary_retest") {
      const remaining = boundaryQueue.filter((m) => m !== currentMidi);
      setBoundaryQueue(remaining);
      if (remaining.length === 0) {
        nextSession = { ...nextSession, status: "review", currentTargetMidi: null, currentTargetNote: null };
        setSession(nextSession);
        setPhase("done");
        finalizeProfile(nextSession);
        setStep("review");
        setMessage("Boundary retest complete");
      } else {
        nextSession = {
          ...nextSession,
          status: "retesting_boundaries",
          currentTargetMidi: remaining[0],
          currentTargetNote: midiToNoteName(remaining[0]),
        };
        setSession(nextSession);
        setMessage(`Boundary retest → ${midiToNoteName(remaining[0])}`);
      }
      setPendingAnalysis(null);
      setAskEffort(false);
      return;
    }

    const advanced = advanceAfterNoteResult({
      session: nextSession,
      phase,
      targetMidi: currentMidi,
      consecutiveFailedNotes,
    });
    applyAdvance(nextSession, advanced);
    setPendingAnalysis(null);
    setAskEffort(false);
  }

  function applyAdvance(
    nextSession: VocalMeasurementSession,
    advanced: ReturnType<typeof advanceAfterNoteResult>,
  ) {
    setConsecutiveFailedNotes(advanced.consecutiveFailedNotes);
    setPhase(advanced.phase);

    if (advanced.phase === "boundary_retest") {
      const queue = getBoundaryRetestTargets(nextSession.attempts);
      setBoundaryQueue(queue);
      const first = queue[0] ?? null;
      const updated = {
        ...nextSession,
        status: advanced.status,
        currentTargetMidi: first,
        currentTargetNote: first != null ? midiToNoteName(first) : null,
      };
      setSession(updated);
      if (!first) {
        finalizeProfile(updated);
        setStep("review");
      }
      setMessage(
        first
          ? `Boundary retest starting at ${midiToNoteName(first)}`
          : "Moving to review",
      );
      return;
    }

    if (advanced.phase === "done" || advanced.status === "review") {
      const updated = {
        ...nextSession,
        status: "review" as const,
        currentTargetMidi: null,
        currentTargetNote: null,
      };
      setSession(updated);
      finalizeProfile(updated);
      setStep("review");
      setMessage("Measurement complete");
      return;
    }

    const updated = {
      ...nextSession,
      status: advanced.status,
      currentTargetMidi: advanced.nextMidi,
      currentTargetNote:
        advanced.nextMidi != null ? midiToNoteName(advanced.nextMidi) : null,
    };
    setSession(updated);
    setMessage(
      `${advanced.phase} → ${
        advanced.nextMidi != null ? midiToNoteName(advanced.nextMidi) : "?"
      }`,
    );
  }

  function finalizeProfile(sess: VocalMeasurementSession) {
    const generated = generateVoiceProfile({
      outcomes: summarizeNotes(sess.attempts),
      displayName,
      engine: "praat",
    });
    setProfile(generated);
    setSession((prev) => ({ ...prev, generatedProfile: generated, status: "review" }));
  }

  async function saveProfile() {
    if (!profile) return;
    const res = await fetch("/api/vocal-profile/current", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile }),
    });
    const json = await res.json();
    setMessage(json.success ? "Saved data/voice-profile.json" : json.error?.message);
  }

  async function handleMicTestRecord() {
    if (!mic.streamRef.current) return;
    setBusy(true);
    try {
      const blob = await recorder.runMeasurement(mic.streamRef.current, 440);
      if (blob) {
        if (testBlobUrl) URL.revokeObjectURL(testBlobUrl);
        setTestBlobUrl(URL.createObjectURL(blob));
        setMessage("Test recording ready — play it back below");
      }
    } finally {
      setBusy(false);
      recorder.reset();
    }
  }

  const melodyDemo: VocalMelodyNote[] = profile
    ? [
        {
          midi: profile.ranges.comfortable.lowestMidi + 2,
          startBeat: 0,
          durationBeats: 2,
          section: "verse",
        },
        {
          midi: profile.ranges.comfortable.highestMidi,
          startBeat: 2,
          durationBeats: 2,
          section: "chorus",
        },
        {
          midi: profile.sectionPreferences.maximumPeakMidi,
          startBeat: 4,
          durationBeats: 1,
          section: "chorus",
        },
      ]
    : [];

  const melodyEval = profile ? evaluateMelody(melodyDemo, profile) : null;
  const bestKey = profile ? findBestVocalKey(melodyDemo, profile) : null;

  const selectedAttempts =
    selectedMidi == null
      ? []
      : session.attempts.filter((a) => a.targetMidi === selectedMidi);

  if (!hydrated) {
    return <div className="p-10 text-stone-500">Loading…</div>;
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.2em] text-teal-700">
          Vocal Profile Calibrator
        </p>
        <h1 className="text-3xl font-semibold text-stone-900">
          Guided measurement + Praat
        </h1>
        <p className="text-stone-600">
          절대음감이 필요 없습니다. 화면의 실시간 음을 보면서 맞추고, 최종 판정은
          로컬 Praat이 합니다. 기본 판정은 <strong>완화(lenient)</strong> 모드입니다.
        </p>
        <p className="text-sm text-stone-500">
          Praat:{" "}
          <code className="rounded bg-stone-200 px-1">
            winget install --id UniversityOfAmsterdam.praat -e
          </code>
        </p>
        <nav className="flex flex-wrap gap-2 text-sm">
          {(
            [
              "prep",
              "mic",
              "explore-low",
              "explore-high",
              "start",
              "measure",
              "review",
            ] as WizardStep[]
          ).map((s) => (
              <span
                key={s}
                className={`rounded-full px-3 py-1 ${
                  step === s
                    ? "bg-teal-700 text-white"
                    : "bg-stone-200 text-stone-600"
                }`}
              >
                {s}
              </span>
            ),
          )}
        </nav>
        <label className="flex items-center gap-2 text-sm text-stone-700">
          판정 모드
          <select
            className="rounded border border-stone-300 px-2 py-1"
            value={preset}
            onChange={(e) => setPreset(e.target.value as AnalysisPreset)}
          >
            <option value="lenient">
              완화 (±{ANALYSIS_PRESETS.lenient.maximumAbsoluteCentsError}¢) — 추천
            </option>
            <option value="strict">
              엄격 (±{ANALYSIS_PRESETS.strict.maximumAbsoluteCentsError}¢)
            </option>
          </select>
        </label>
      </header>

      <MeasurementProgressBar info={progressInfo} />

      {step === "prep" && (
        <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-xl font-medium">Preparation</h2>
          <ul className="list-disc space-y-1 pl-5 text-stone-700">
            {PREP_ITEMS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={prepOk}
              onChange={(e) => setPrepOk(e.target.checked)}
            />
            I understand these instructions (not medical advice).
          </label>
          <button
            type="button"
            disabled={!prepOk}
            onClick={() => setStep("mic")}
            className="rounded-md bg-teal-700 px-4 py-2 text-white disabled:opacity-40"
          >
            Continue to microphone setup
          </button>
        </section>
      )}

      {step === "mic" && (
        <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-xl font-medium">Microphone setup</h2>
          <label className="block text-sm">
            Display name
            <input
              className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            Input device
            <select
              className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
              value={mic.deviceId ?? ""}
              onChange={(e) => void mic.setDeviceId(e.target.value)}
            >
              {mic.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || d.deviceId.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <div className="h-2 rounded bg-stone-200">
            <div
              className={`h-full ${mic.clipping ? "bg-red-600" : "bg-teal-600"}`}
              style={{ width: `${Math.min(100, Math.round(mic.level * 300))}%` }}
            />
          </div>
          <p className="text-sm text-stone-600">
            Peak {mic.peak.toFixed(2)} ·{" "}
            {mic.clipping
              ? "CLIPPING"
              : mic.level < 0.002
                ? "No / low signal"
                : "Signal OK"}
          </p>
          {mic.peak >= 0.85 && (
            <label className="flex items-center gap-2 text-sm text-amber-800">
              <input
                type="checkbox"
                checked={noiseOverride}
                onChange={(e) => setNoiseOverride(e.target.checked)}
              />
              Override moderate level warning
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded border border-stone-300 px-3 py-2 text-sm"
              onClick={() => void mic.requestAccess(mic.deviceId)}
            >
              Enable microphone
            </button>
            <button
              type="button"
              className="rounded border border-stone-300 px-3 py-2 text-sm"
              disabled={mic.permission !== "granted" || busy}
              onClick={() => void handleMicTestRecord()}
            >
              Test record ({MEASUREMENT_TIMING.recordingDurationMs / 1000}s)
            </button>
            {testBlobUrl && (
              <audio controls src={testBlobUrl} className="h-10" />
            )}
          </div>
          <button
            type="button"
            disabled={!micReady}
            onClick={() => setStep("explore-low")}
            className="rounded-md bg-teal-700 px-4 py-2 text-white disabled:opacity-40"
          >
            Continue — find lowest note
          </button>
          {!micReady && (
            <p className="text-sm text-red-700">
              Fix mic permission / signal / clipping before continuing.
            </p>
          )}
        </section>
      )}

      {step === "explore-low" && (
        <ExploreRangeStep
          mode="low"
          stream={mic.stream}
          onConfirm={(midi) => {
            setExploredLowMidi(midi);
            setStep("explore-high");
            setMessage(`Lowest locked: ${midiToNoteName(midi)}`);
          }}
          onSkip={() => setStep("start")}
        />
      )}

      {step === "explore-high" && (
        <ExploreRangeStep
          mode="high"
          stream={mic.stream}
          onConfirm={(midi) => {
            setExploredHighMidi(midi);
            const mid =
              exploredLowMidi != null
                ? Math.round((exploredLowMidi + midi) / 2)
                : midi - 12;
            beginMeasurement(midiToNoteName(Math.max(36, Math.min(84, mid))));
            setMessage(
              `Range explore ${exploredLowMidi != null ? midiToNoteName(exploredLowMidi) : "?"}–${midiToNoteName(midi)} → start ${midiToNoteName(Math.max(36, Math.min(84, mid)))}`,
            );
          }}
          onSkip={() => setStep("start")}
        />
      )}

      {step === "start" && (
        <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-xl font-medium">Starting note</h2>
          <p className="text-sm text-stone-600">
            Pick a comfortable middle note. Confirm it feels repeatable before
            the full sweep.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded border border-stone-300 px-3 py-2"
              onClick={() => beginMeasurement("C3")}
            >
              Try C3
            </button>
            <button
              type="button"
              className="rounded border border-stone-300 px-3 py-2"
              onClick={() => beginMeasurement("C4")}
            >
              Try C4
            </button>
          </div>
          <label className="block text-sm">
            Manual starting note
            <input
              className="mt-1 w-full max-w-xs rounded border border-stone-300 px-3 py-2"
              defaultValue="D3"
              id="manual-start"
            />
          </label>
          <button
            type="button"
            className="rounded-md bg-teal-700 px-4 py-2 text-white"
            onClick={() => {
              const el = document.getElementById(
                "manual-start",
              ) as HTMLInputElement | null;
              try {
                beginMeasurement(el?.value?.trim() || "C3");
              } catch {
                setMessage("Invalid note name");
              }
            }}
          >
            Start guided measurement
          </button>
        </section>
      )}

      {step === "measure" && (
        <section className="space-y-4">
          <LivePitchPanel
            stepLabel={`${phase}`}
            title={`목표 ${midiToNoteName(currentMidi)} 에 맞춰 '아—'`}
            subtitle="실시간으로 지금 부르는 음이 보여요. 절대음감 없이 화면만 보고 맞추면 됩니다."
            hint={`유지하면 링이 차요 · 그다음 Record + Praat (${MEASUREMENT_TIMING.recordingDurationMs / 1000}s)`}
            note={liveMeasure.frame.note}
            cents={
              liveMeasure.frame.hz != null
                ? 1200 *
                  Math.log2(liveMeasure.frame.hz / midiToHz(currentMidi))
                : null
            }
            rms={liveMeasure.frame.rms}
            holdProgress={liveMeasure.holdProgress}
            targetNote={midiToNoteName(currentMidi)}
            targetCentsHint={
              liveMeasure.frame.note
                ? `지금 ${liveMeasure.frame.note}`
                : "소리를 내 보세요"
            }
            extremeLabel="탐색에서 잡은 범위"
            extremeMidi={
              phase === "descending"
                ? exploredLowMidi
                : phase === "ascending"
                  ? exploredHighMidi
                  : null
            }
          />

          <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-xl font-medium">
            Praat 확정 · attempt{" "}
            {nextAttemptNumber(
              attemptsForNote(
                session.attempts,
                currentMidi,
                phase === "descending"
                  ? "descending"
                  : phase === "ascending"
                    ? "ascending"
                    : "boundary_retest",
              ),
            )}{" "}
            / 3 · 연속 실패 음 {consecutiveFailedNotes}
          </h2>
          <p className="text-sm text-stone-600">
            판정 프리셋: <strong>{preset}</strong> (±
            {ANALYSIS_PRESETS[preset].maximumAbsoluteCentsError} cents)
          </p>
          {liveRetargetMidi != null && !pendingAnalysis && (
            <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950">
              지금은{" "}
              <strong>{midiToNoteName(liveRetargetMidi)}</strong> 쪽으로
              들립니다 (목표 {midiToNoteName(currentMidi)}). 세미톤 시험에서는
              목표와 다르면 Fail이 맞지만, 실제로 내는 음으로 타깃을 바꿀 수
              있습니다.
              <button
                type="button"
                className="ml-2 rounded bg-sky-700 px-2 py-1 text-xs text-white"
                onClick={() => retargetTo(liveRetargetMidi)}
              >
                {midiToNoteName(liveRetargetMidi)}로 타깃 변경
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || askEffort}
              onClick={() => void runPraatAttempt()}
              className="rounded-md bg-teal-700 px-4 py-2 text-white disabled:opacity-40"
            >
              {busy
                ? `${recorder.phase}${recorder.countdown != null ? ` ${recorder.countdown}` : ""}…`
                : "Record + Praat analyze"}
            </button>
            <button
              type="button"
              className="rounded border border-stone-300 px-3 py-2 text-sm"
              onClick={() => {
                setSession((s) => ({ ...s, status: "cancelled" }));
                setStep("review");
                finalizeProfile(session);
              }}
            >
              Stop & review partial
            </button>
          </div>

          {(askEffort || pendingAnalysis) && (
            <div className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-3">
              {pendingAnalysis && (
                <div className="space-y-1 text-sm">
                  <p>
                    Detected {pendingAnalysis.medianHz?.toFixed(1) ?? "—"} Hz ·{" "}
                    {pendingAnalysis.centsError?.toFixed(1) ?? "—"} cents ·{" "}
                    <strong>
                      {pendingAnalysis.passed ? "PASS" : "FAIL"}
                    </strong>
                  </p>
                  {!pendingAnalysis.passed && (
                    <p className="text-amber-900">
                      {formatFailureReasons(pendingAnalysis.failureReasons)}
                    </p>
                  )}
                  {analysisRetargetMidi != null && (
                    <div className="rounded border border-sky-300 bg-white px-2 py-2 text-sky-950">
                      <p>
                        감지된 음은{" "}
                        <strong>
                          {midiToNoteName(analysisRetargetMidi)}
                        </strong>
                        에 가깝습니다. 목표 {midiToNoteName(currentMidi)} 시험은
                        Fail로 남고, 타깃만 바꿀 수 있습니다 (자동 OK 아님).
                      </p>
                      <button
                        type="button"
                        className="mt-2 rounded bg-sky-700 px-3 py-1.5 text-xs font-medium text-white"
                        onClick={() => retargetTo(analysisRetargetMidi)}
                      >
                        감지된 {midiToNoteName(analysisRetargetMidi)}로 타깃
                        변경 후 재녹음
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <label className="text-sm">
                  Effort
                  <select
                    className="mt-1 w-full rounded border px-2 py-1"
                    value={String(effort)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setEffort(
                        v === "pain" ? "pain" : (Number(v) as 1 | 2 | 3 | 4 | 5),
                      );
                    }}
                  >
                    <option value="1">1 comfortable+</option>
                    <option value="2">2 comfortable</option>
                    <option value="3">3 concentration</option>
                    <option value="4">4 usable</option>
                    <option value="5">5 near limit</option>
                    <option value="pain">Pain</option>
                  </select>
                </label>
                <label className="text-sm">
                  Vocal mode
                  <select
                    className="mt-1 w-full rounded border px-2 py-1"
                    value={vocalMode}
                    onChange={(e) =>
                      setVocalMode(
                        e.target.value as VocalMeasurementAttempt["userInput"]["vocalMode"],
                      )
                    }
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
              {askEffort && pendingAnalysis && (
                <button
                  type="button"
                  className="rounded bg-stone-900 px-3 py-2 text-sm text-white"
                  onClick={() => void commitAttempt(pendingAnalysis, effort)}
                >
                  Continue
                </button>
              )}
            </div>
          )}

          <ul className="max-h-48 overflow-auto text-sm text-stone-700">
            {session.attempts.slice(-8).map((a) => (
              <li key={a.attemptId}>
                {a.targetNote} · {a.direction} · #{a.attemptNumber} ·{" "}
                {a.analysis?.passed ? "pass" : "fail"}
                {!a.analysis?.passed && a.analysis?.failureReasons.length
                  ? ` — ${formatFailureReasons(a.analysis.failureReasons)}`
                  : ""}{" "}
                · effort {String(a.userInput.effort)}
              </li>
            ))}
          </ul>
          </div>
        </section>
      )}

      {step === "review" && profile && (
        <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-xl font-medium">Results</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            <div>
              <dt className="text-stone-500">Absolute</dt>
              <dd>
                {profile.ranges.absolute.lowestNote}–
                {profile.ranges.absolute.highestNote}
              </dd>
            </div>
            <div>
              <dt className="text-stone-500">Usable</dt>
              <dd>
                {profile.ranges.usable.lowestNote}–
                {profile.ranges.usable.highestNote}
              </dd>
            </div>
            <div>
              <dt className="text-stone-500">Comfortable</dt>
              <dd>
                {profile.ranges.comfortable.lowestNote}–
                {profile.ranges.comfortable.highestNote}
              </dd>
            </div>
            <div>
              <dt className="text-stone-500">Peak / confidence</dt>
              <dd>
                MIDI {profile.sectionPreferences.maximumPeakMidi} ·{" "}
                {(profile.measurement.confidence * 100).toFixed(0)}%
              </dd>
            </div>
          </dl>

          <PianoRangeView
            absolute={profile.ranges.absolute}
            usable={profile.ranges.usable}
            comfortable={profile.ranges.comfortable}
            maximumPeakMidi={profile.sectionPreferences.maximumPeakMidi}
            selectedMidi={selectedMidi}
            onSelect={setSelectedMidi}
          />

          {selectedMidi != null && (
            <div className="rounded border border-stone-100 bg-stone-50 p-3 text-sm">
              <p className="font-medium">{midiToNoteName(selectedMidi)}</p>
              {selectedAttempts.length === 0 ? (
                <p className="text-stone-500">No attempts for this key</p>
              ) : (
                selectedAttempts.map((a) => (
                  <p key={a.attemptId}>
                    #{a.attemptNumber} {a.direction}:{" "}
                    {a.analysis?.medianHz?.toFixed(1)} Hz,{" "}
                    {a.analysis?.centsError?.toFixed(1)} cents, effort{" "}
                    {String(a.userInput.effort)}, {a.userInput.vocalMode},{" "}
                    {a.analysis?.passed ? "pass" : a.analysis?.failureReasons.join("/")}
                  </p>
                ))
              )}
              <button
                type="button"
                className="mt-2 text-xs text-red-700"
                onClick={() => {
                  touchSession((prev) => ({
                    ...prev,
                    attempts: prev.attempts.map((a) =>
                      a.targetMidi === selectedMidi
                        ? {
                            ...a,
                            userInput: {
                              ...a.userInput,
                              note: "[excluded]",
                            },
                          }
                        : a,
                    ),
                  }));
                  const regenerated = generateVoiceProfile({
                    outcomes: summarizeNotes(
                      session.attempts.map((a) =>
                        a.targetMidi === selectedMidi
                          ? {
                              ...a,
                              userInput: {
                                ...a.userInput,
                                note: "[excluded]",
                              },
                            }
                          : a,
                      ),
                    ),
                    displayName,
                  });
                  regenerated.measurement.manuallyEdited = true;
                  setProfile(regenerated);
                }}
              >
                Exclude this note & regenerate
              </button>
            </div>
          )}

          {melodyEval && (
            <div className="rounded border border-stone-200 p-3 text-sm">
              <p className="font-medium">Melody check (demo phrase)</p>
              <p>
                valid={String(melodyEval.valid)} · overall=
                {melodyEval.scores.overall.toFixed(2)} · comfortable=
                {(melodyEval.scores.comfortableDurationRatio * 100).toFixed(0)}%
              </p>
              {bestKey && (
                <p>
                  Best key search: octave {bestKey.octaveShift}, transpose{" "}
                  {bestKey.semitones}, score {bestKey.score.toFixed(2)}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void saveProfile()}
              className="rounded-md bg-teal-700 px-4 py-2 text-white"
            >
              Save voice-profile.json
            </button>
            <button
              type="button"
              onClick={() =>
                downloadJson(rawExportFilename(session), rawExport)
              }
              className="rounded-md bg-stone-900 px-4 py-2 text-white"
            >
              Download RAW JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("prep");
                setPrepOk(false);
                setSession(createEmptySession({ startingNote: "C3" }));
                setProfile(null);
              }}
              className="rounded border border-stone-300 px-3 py-2 text-sm"
            >
              New session
            </button>
            <label className="cursor-pointer rounded border border-stone-300 px-3 py-2 text-sm">
              Import RAW
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const parsed = parseRawExport(
                        JSON.parse(String(reader.result)),
                      );
                      setSession(parsed.session);
                      setDisplayName(parsed.displayName);
                      if (parsed.session.generatedProfile) {
                        setProfile(parsed.session.generatedProfile);
                      } else {
                        finalizeProfile(parsed.session);
                      }
                      setStep("review");
                    } catch (err) {
                      setMessage(
                        err instanceof Error ? err.message : "Import failed",
                      );
                    }
                  };
                  reader.readAsText(file);
                }}
              />
            </label>
          </div>

          <pre className="max-h-64 overflow-auto rounded bg-stone-950 p-3 text-xs text-stone-100">
            {JSON.stringify(profile, null, 2)}
          </pre>
        </section>
      )}

      {message && (
        <p className="rounded bg-teal-50 px-4 py-3 text-sm text-teal-950">
          {message}
        </p>
      )}

      <details className="rounded border border-stone-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          Passing notes summary ({outcomes.filter((o) => o.passed).length})
        </summary>
        <ul className="mt-2 space-y-1">
          {outcomes.map((o) => (
            <li key={o.targetMidi}>
              {o.targetNote}: {o.passed ? "pass" : "fail"} · effort{" "}
              {String(o.effort)} · conf {o.bestConfidence.toFixed(2)}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
