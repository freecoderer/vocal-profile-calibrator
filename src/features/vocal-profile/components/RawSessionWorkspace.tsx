"use client";

import { useEffect, useMemo, useState } from "react";
import { noteNameToMidi } from "../lib/notes";
import { createDemoSession } from "../lib/demo-session";
import {
  buildRawExport,
  createEmptySession,
  createManualAttempt,
  downloadJson,
  parseRawExport,
  rawExportFilename,
} from "../lib/raw-session";
import type {
  VocalMeasurementAttempt,
  VocalMeasurementSession,
} from "../schema/measurement-session.schema";
import { PraatCapturePanel } from "./PraatCapturePanel";

const STORAGE_KEY = "vocal-checker:raw-session-v1";

type EffortValue = VocalMeasurementAttempt["userInput"]["effort"];
type VocalMode = VocalMeasurementAttempt["userInput"]["vocalMode"];

function loadStoredSession(): VocalMeasurementSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VocalMeasurementSession;
    return parsed;
  } catch {
    return null;
  }
}

export function RawSessionWorkspace() {
  const [displayName, setDisplayName] = useState("Dong Hyeon Kim");
  const [session, setSession] = useState<VocalMeasurementSession>(() =>
    createEmptySession({ startingNote: "C3" }),
  );
  const [hydrated, setHydrated] = useState(false);
  const [targetNote, setTargetNote] = useState("C3");
  const [effort, setEffort] = useState<EffortValue>(2);
  const [vocalMode, setVocalMode] = useState<VocalMode>("unknown");
  const [passed, setPassed] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    const stored = loadStoredSession();
    if (stored) {
      setSession(stored);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }, [session, hydrated]);

  const rawExport = useMemo(
    () =>
      buildRawExport({
        session,
        displayName,
        referenceA4Hz: 440,
      }),
    [session, displayName],
  );

  const jsonPreview = useMemo(
    () => JSON.stringify(rawExport, null, 2),
    [rawExport],
  );

  function touchSession(
    updater: (prev: VocalMeasurementSession) => VocalMeasurementSession,
  ) {
    setSession((prev) => {
      const next = updater(prev);
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }

  function handleAddAttempt() {
    setImportError(null);
    try {
      noteNameToMidi(targetNote);
    } catch {
      setStatusMessage(`Invalid note: ${targetNote}`);
      return;
    }

    const attempt = createManualAttempt({
      targetNote,
      effort,
      vocalMode,
      passed,
      direction: "manual",
      attemptNumber: 1,
    });

    touchSession((prev) => ({
      ...prev,
      status: prev.status === "setup" ? "review" : prev.status,
      currentTargetNote: attempt.targetNote,
      currentTargetMidi: attempt.targetMidi,
      attempts: [...prev.attempts, attempt],
    }));
    setStatusMessage(`Added attempt for ${attempt.targetNote}`);
  }

  function handleRemoveAttempt(attemptId: string) {
    touchSession((prev) => ({
      ...prev,
      attempts: prev.attempts.filter((a) => a.attemptId !== attemptId),
    }));
  }

  function handleNewSession() {
    setSession(createEmptySession({ startingNote: "C3" }));
    setStatusMessage("Started a new empty session");
    setImportError(null);
  }

  function handleLoadDemo() {
    setSession(createDemoSession());
    setStatusMessage("Loaded demo RAW attempts (placeholder data)");
    setImportError(null);
  }

  function handleExport() {
    downloadJson(rawExportFilename(session), rawExport);
    setStatusMessage(`Downloaded ${rawExportFilename(session)}`);
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(jsonPreview);
    setStatusMessage("Copied RAW JSON to clipboard");
  }

  function handleImportFile(file: File) {
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? "");
        const parsed = parseRawExport(JSON.parse(text));
        setSession(parsed.session);
        setDisplayName(parsed.displayName);
        setStatusMessage(`Imported RAW export from ${file.name}`);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Invalid RAW JSON";
        setImportError(message);
        setStatusMessage(null);
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-[0.2em] text-teal-700">
          Vocal Profile Calibrator
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-stone-900">
          RAW measurement export
        </h1>
        <p className="max-w-2xl text-stone-600">
          Record notes, analyze them with local Praat, and download attempt-level
          RAW JSON. Skill refinement and{" "}
          <code className="rounded bg-stone-100 px-1 text-sm">voice-profile.json</code>{" "}
          packaging are intentionally skipped for now.
        </p>
      </header>

      <section className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
            <h2 className="text-lg font-medium text-stone-900">Session</h2>
            <label className="block space-y-1 text-sm">
              <span className="text-stone-600">Display name</span>
              <input
                className="w-full rounded-md border border-stone-300 px-3 py-2"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
            <dl className="grid grid-cols-2 gap-2 text-sm text-stone-700">
              <div>
                <dt className="text-stone-500">Session ID</dt>
                <dd className="break-all font-mono text-xs">{session.sessionId}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Status</dt>
                <dd>{session.status}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Starting note</dt>
                <dd>
                  {session.startingNote} (MIDI {session.startingMidi})
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Attempts</dt>
                <dd>{session.attempts.length}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleNewSession}
                className="rounded-md border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50"
              >
                New session
              </button>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="rounded-md border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50"
              >
                Load demo RAW
              </button>
              <label className="cursor-pointer rounded-md border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">
                Import RAW JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImportFile(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          <PraatCapturePanel
            targetNote={targetNote}
            onTargetNoteChange={setTargetNote}
            effort={effort}
            onEffortChange={setEffort}
            vocalMode={vocalMode}
            onVocalModeChange={setVocalMode}
            onAttemptCaptured={(attempt) => {
              touchSession((prev) => ({
                ...prev,
                status: prev.status === "setup" ? "review" : prev.status,
                currentTargetNote: attempt.targetNote,
                currentTargetMidi: attempt.targetMidi,
                attempts: [...prev.attempts, attempt],
              }));
            }}
          />

          <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
            <h2 className="text-lg font-medium text-stone-900">
              Add manual attempt
            </h2>
            <p className="text-sm text-stone-500">
              Fallback without Praat — useful for draft RAW shapes or when the
              mic is unavailable.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-sm">
                <span className="text-stone-600">Target note</span>
                <input
                  className="w-full rounded-md border border-stone-300 px-3 py-2"
                  value={targetNote}
                  onChange={(e) => setTargetNote(e.target.value)}
                  placeholder="C3"
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="text-stone-600">Effort</span>
                <select
                  className="w-full rounded-md border border-stone-300 px-3 py-2"
                  value={effort === null ? "" : String(effort)}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "pain") setEffort("pain");
                    else if (v === "") setEffort(null);
                    else setEffort(Number(v) as 1 | 2 | 3 | 4 | 5);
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
                  className="w-full rounded-md border border-stone-300 px-3 py-2"
                  value={vocalMode}
                  onChange={(e) =>
                    setVocalMode(e.target.value as VocalMode)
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
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input
                  type="checkbox"
                  checked={passed}
                  onChange={(e) => setPassed(e.target.checked)}
                />
                <span className="text-stone-700">Marked as passed</span>
              </label>
            </div>
            <button
              type="button"
              onClick={handleAddAttempt}
              className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Add attempt
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
            <h2 className="text-lg font-medium text-stone-900">Attempts</h2>
            {session.attempts.length === 0 ? (
              <p className="text-sm text-stone-500">
                No attempts yet. Add one or load demo RAW data.
              </p>
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
                {session.attempts.map((attempt) => (
                  <li
                    key={attempt.attemptId}
                    className="flex items-start justify-between gap-3 rounded-md border border-stone-100 bg-stone-50 px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-stone-900">
                        {attempt.targetNote}{" "}
                        <span className="font-normal text-stone-500">
                          MIDI {attempt.targetMidi}
                        </span>
                      </div>
                      <div className="text-stone-600">
                        {attempt.analysis?.passed ? "pass" : "fail"} · effort{" "}
                        {String(attempt.userInput.effort)} ·{" "}
                        {attempt.userInput.vocalMode} · {attempt.direction}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAttempt(attempt.attemptId)}
                      className="text-xs text-stone-500 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-stone-900">
              RAW JSON preview
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="rounded-md border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={handleExport}
                className="rounded-md bg-stone-900 px-3 py-2 text-sm font-medium text-white hover:bg-stone-800"
              >
                Download RAW JSON
              </button>
            </div>
          </div>
          <p className="text-xs text-stone-500">
            Envelope:{" "}
            <code>exportKind: &quot;vocal-measurement-raw&quot;</code> · includes
            full session + attempts. Not a composition Skill.
          </p>
          <pre className="max-h-[40rem] overflow-auto rounded-lg bg-stone-950 p-4 text-xs leading-relaxed text-stone-100">
            {jsonPreview}
          </pre>
        </div>
      </section>

      {(statusMessage || importError) && (
        <div
          className={`rounded-md px-4 py-3 text-sm ${
            importError
              ? "bg-red-50 text-red-800"
              : "bg-teal-50 text-teal-900"
          }`}
        >
          {importError ?? statusMessage}
        </div>
      )}
    </div>
  );
}
